#!/usr/bin/env node
import fs from "node:fs";
import process from "node:process";

function getArg(name) {
  const idx = process.argv.indexOf(name);
  return idx !== -1 && idx + 1 < process.argv.length
    ? process.argv[idx + 1]
    : null;
}

const outPath = getArg("--out");
const fullXmlPath = getArg("--full-xml");
const outlineXmlPath = getArg("--outline-xml");
const treeListPath = getArg("--tree-list");

if (!outPath) {
  process.stderr.write("Missing --out");
  process.exit(1);
}

function extractFileBlocks(xmlText) {
  const blocks = [];
  const re =
    /^<file path="([^"]+)">[\s\S]*?^<\/file>(?=\r?\n(?:\r?\n<file path="|\r?\n?<\/files>))/gm;
  for (const m of xmlText.matchAll(re)) {
    blocks.push({ path: m[1].replace(/\\/g, "/"), xml: m[0] });
  }
  return blocks;
}

function extractSummary(xmlText) {
  const m = xmlText.match(/<file_summary>[\s\S]*?<\/file_summary>/);
  return m ? m[0] : null;
}

function buildTree(entries) {
  // entries: [{ path, mode }]
  const root = new Map();
  for (const { path: filePath, mode } of entries) {
    const parts = filePath.split("/").filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLeaf = i === parts.length - 1;
      if (!node.has(part)) {
        node.set(part, isLeaf ? { __leaf: true, mode } : new Map());
      } else if (isLeaf) {
        node.set(part, { __leaf: true, mode });
      }
      node = node.get(part);
    }
  }

  const lines = [];
  function walk(map, indent) {
    const keys = [...map.keys()].sort((a, b) => {
      const aDir = !map.get(a).__leaf;
      const bDir = !map.get(b).__leaf;
      if (aDir !== bDir) return aDir ? -1 : 1;
      return a.localeCompare(b);
    });
    for (const k of keys) {
      const val = map.get(k);
      if (val.__leaf) {
        const tag =
          val.mode === "outline"
            ? "  [outline]"
            : val.mode === "tree"
              ? "  [tree-only]"
              : "";
        lines.push(`${"  ".repeat(indent)}${k}${tag}`);
      } else {
        lines.push(`${"  ".repeat(indent)}${k}/`);
        walk(val, indent + 1);
      }
    }
  }
  walk(root, 0);
  return lines.join("\n");
}

const fullXml =
  fullXmlPath && fs.existsSync(fullXmlPath)
    ? fs.readFileSync(fullXmlPath, "utf8")
    : "";
const outlineXml =
  outlineXmlPath && fs.existsSync(outlineXmlPath)
    ? fs.readFileSync(outlineXmlPath, "utf8")
    : "";
const treePaths =
  treeListPath && fs.existsSync(treeListPath)
    ? fs
        .readFileSync(treeListPath, "utf8")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

const fullBlocks = fullXml ? extractFileBlocks(fullXml) : [];
const outlineBlocks = outlineXml ? extractFileBlocks(outlineXml) : [];

const allTreeEntries = [
  ...fullBlocks.map((b) => ({ path: b.path, mode: "full" })),
  ...outlineBlocks.map((b) => ({ path: b.path, mode: "outline" })),
  ...treePaths.map((p) => ({ path: p.replace(/\\/g, "/"), mode: "tree" })),
];

const summary =
  extractSummary(fullXml) ||
  extractSummary(outlineXml) ||
  `<file_summary>
This file is a merged representation of selected codebase paths.
Modes: full (complete contents), outline (signatures/declarations without bodies), tree-only (path structure only).
</file_summary>`;

const taggedOutlineBlocks = outlineBlocks.map((b) =>
  b.xml.replace(/^<file path="([^"]+)">/, '<file path="$1" mode="outline">'),
);

const allFileBlocks = [...fullBlocks.map((b) => b.xml), ...taggedOutlineBlocks];

const finalXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  "<repomix>",
  "This file is a merged representation of the selected codebase, combined into a single document by Repomix.",
  "",
  summary,
  "",
  "<directory_structure>",
  buildTree(allTreeEntries),
  "</directory_structure>",
  "",
  "<files>",
  allFileBlocks.length
    ? "This section contains the contents of the repository's files.\n\n" +
      allFileBlocks.join("\n\n")
    : "",
  "</files>",
  "",
  "</repomix>",
  "",
].join("\n");

fs.writeFileSync(outPath, finalXml, "utf8");
