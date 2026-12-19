#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const IS_WIN = process.platform === "win32";
const TAGGED = process.argv.includes("--tagged");

const CODE_EXTS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".vue",
  ".svelte",
];
const INDEX_EXTS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
];
const JS_TS_EXTS = new Set([
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".vue",
  ".svelte",
]);
const STYLE_EXTS = new Set([".css", ".scss", ".sass", ".less"]);
const JS_FROM_TS_MAP = {
  ".js": [".ts", ".tsx", ".js"],
  ".jsx": [".tsx", ".jsx"],
  ".mjs": [".mts", ".mjs"],
  ".cjs": [".cts", ".cjs"],
};

const IMPORT_MODE_ARG = process.argv.find((a) =>
  a.startsWith("--import-mode="),
);
const IMPORT_MODE = IMPORT_MODE_ARG ? IMPORT_MODE_ARG.split("=")[1] : "full";

const toPosix = (p) => p.replace(/\\/g, "/");
const toKey = (p) => (IS_WIN ? p.toLowerCase() : p);

function isInsideRoot(absPath) {
  const rel = path.relative(ROOT, absPath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function stripJsonCommentsAndTrailingCommas(raw) {
  let out = "";
  let i = 0;
  let inStr = false;
  while (i < raw.length) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inStr) {
      out += ch;
      if (ch === "\\" && i + 1 < raw.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '"') inStr = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < raw.length && raw[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

const aliasCache = new Map();

function getAncestorDirs(fromAbs) {
  const dirs = [];
  const rootKey = toKey(ROOT);
  let dir = path.dirname(fromAbs);
  while (true) {
    if (!isInsideRoot(dir) && toKey(dir) !== rootKey) break;
    dirs.push(dir);
    if (toKey(dir) === rootKey) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return dirs;
}

function loadAliasConfigForDir(dir) {
  const key = toKey(dir);
  if (aliasCache.has(key)) return aliasCache.get(key);

  let result = null;
  for (const name of ["tsconfig.json", "jsconfig.json"]) {
    const cfgPath = path.join(dir, name);
    if (!isFile(cfgPath)) continue;
    try {
      const parsed = JSON.parse(
        stripJsonCommentsAndTrailingCommas(fs.readFileSync(cfgPath, "utf8")),
      );
      const compiler = parsed?.compilerOptions ?? {};
      const baseUrl = compiler.baseUrl
        ? path.resolve(dir, compiler.baseUrl)
        : dir;
      const paths =
        compiler.paths && typeof compiler.paths === "object"
          ? compiler.paths
          : {};
      result = { baseUrl, paths, hasBaseUrl: Boolean(compiler.baseUrl) };
      break;
    } catch {
      result = null;
    }
  }

  aliasCache.set(key, result);
  return result;
}

function getAliasConfigs(fromAbs) {
  const configs = [];
  for (const dir of getAncestorDirs(fromAbs)) {
    const cfg = loadAliasConfigForDir(dir);
    if (cfg) configs.push(cfg);
  }
  return configs;
}

function isProjectRoot(dir) {
  if (toKey(dir) === toKey(ROOT)) return true;
  return (
    isFile(path.join(dir, "package.json")) ||
    isFile(path.join(dir, "tsconfig.json")) ||
    isFile(path.join(dir, "jsconfig.json"))
  );
}

function stripCodeComments(code) {
  let out = "";
  let i = 0;
  let quote = null;
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < code.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < code.length && code[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function extractSpecifiers(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!JS_TS_EXTS.has(ext) && !STYLE_EXTS.has(ext)) return [];

  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch {
    return [];
  }

  const code = stripCodeComments(raw);
  const specs = [];

  if (STYLE_EXTS.has(ext)) {
    const cssRe = /@import\s+(?:url\s*\(\s*)?(['"])([^'"\n]+)\1/g;
    for (const m of code.matchAll(cssRe)) specs.push(m[2]);
    return specs;
  }

  // 1. import/export ... from '...'
  const fromRe =
    /(?:^|[;}\n])\s*(?:import|export)\s+(?:type\s+)?(?:[^;={}]|\{[^}]*\})*?\bfrom\s*(['"])([^'"\n]+)\1/g;
  for (const m of code.matchAll(fromRe)) specs.push(m[2]);

  // 2. Side-effect import '...'
  const sideRe = /(?:^|[;}\n])\s*import\s*(['"])([^'"\n]+)\1/g;
  for (const m of code.matchAll(sideRe)) specs.push(m[2]);

  // 3. Dynamic import('...') and require('...')
  const callRe = /\b(?:import|require)\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g;
  for (const m of code.matchAll(callRe)) specs.push(m[2]);

  return specs;
}

function resolveCandidateFile(candidateAbs) {
  if (!isInsideRoot(candidateAbs)) return null;
  const normalized = toPosix(candidateAbs);
  if (normalized.includes("/node_modules/")) return null;

  if (isFile(candidateAbs)) return candidateAbs;

  const ext = path.extname(candidateAbs).toLowerCase();
  if (ext && JS_FROM_TS_MAP[ext]) {
    const stem = candidateAbs.slice(0, -ext.length);
    for (const altExt of JS_FROM_TS_MAP[ext]) {
      if (isFile(stem + altExt)) return stem + altExt;
    }
  }

  for (const tryExt of CODE_EXTS) {
    if (isFile(candidateAbs + tryExt)) return candidateAbs + tryExt;
  }

  for (const idxExt of INDEX_EXTS) {
    const idxFile = path.join(candidateAbs, `index${idxExt}`);
    if (isFile(idxFile)) return idxFile;
  }

  return null;
}

function matchTsconfigPaths(spec, cfg) {
  const candidates = [];
  for (const [pattern, targets] of Object.entries(cfg.paths)) {
    if (!Array.isArray(targets)) continue;
    const starIdx = pattern.indexOf("*");
    if (starIdx === -1) {
      if (spec === pattern) {
        for (const t of targets) {
          candidates.push(path.resolve(cfg.baseUrl, t));
        }
      }
    } else {
      const prefix = pattern.slice(0, starIdx);
      const suffix = pattern.slice(starIdx + 1);
      if (
        spec.startsWith(prefix) &&
        spec.endsWith(suffix) &&
        spec.length >= prefix.length + suffix.length
      ) {
        const wildcard = spec.slice(prefix.length, spec.length - suffix.length);
        for (const t of targets) {
          candidates.push(path.resolve(cfg.baseUrl, t.replace("*", wildcard)));
        }
      }
    }
  }
  return candidates;
}

function resolveSpecifier(rawSpec, fromAbs) {
  const spec = rawSpec.split(/[?#]/)[0].trim();
  if (!spec || /^(https?:|data:|node:|bun:)/i.test(spec)) return null;

  if (spec.startsWith("./") || spec.startsWith("../")) {
    return resolveCandidateFile(path.resolve(path.dirname(fromAbs), spec));
  }

  if (spec.startsWith("/")) {
    return resolveCandidateFile(path.resolve(ROOT, spec.slice(1)));
  }

  const aliasConfigs = getAliasConfigs(fromAbs);

  for (const cfg of aliasConfigs) {
    for (const candidate of matchTsconfigPaths(spec, cfg)) {
      const resolved = resolveCandidateFile(candidate);
      if (resolved) return resolved;
    }
  }

  if (spec.startsWith("@/") || spec.startsWith("~/")) {
    const sub = spec.slice(2);
    for (const dir of getAncestorDirs(fromAbs)) {
      if (!isProjectRoot(dir)) continue;
      const resolved =
        resolveCandidateFile(path.resolve(dir, "src", sub)) ||
        resolveCandidateFile(path.resolve(dir, sub));
      if (resolved) return resolved;
    }
  }

  for (const cfg of aliasConfigs) {
    if (cfg.hasBaseUrl) {
      const resolved = resolveCandidateFile(path.resolve(cfg.baseUrl, spec));
      if (resolved) return resolved;
    }
  }

  return null;
}

function parseDepth(raw) {
  if (raw === "all") return Infinity;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function main() {
  const input = fs.readFileSync(0, "utf8");
  const lines = input.split(/\r?\n/).filter(Boolean);

  const emitted = new Set();
  const orderedKeys = [];
  const entries = new Map(); // key -> { kind, mode, rel }
  const bestDepth = new Map();
  const queue = [];
  let seedCount = 0;

  for (const line of lines) {
    // Expected: depth \t mode \t relPath
    const parts = line.split("\t");
    if (parts.length < 3) continue;

    const depth = parseDepth(parts[0].trim());
    const mode = parts[1].trim() || "full";
    const relInput = parts.slice(2).join("\t").trim();
    if (!relInput) continue;

    const abs = path.resolve(ROOT, relInput);
    if (!isFile(abs)) continue;
    const relPosix = toPosix(path.relative(ROOT, abs));
    const key = toKey(relPosix);

    if (!emitted.has(key)) {
      emitted.add(key);
      orderedKeys.push(key);
      seedCount++;
    }
    // Last-match-wins for explicit seed lines
    entries.set(key, { kind: "seed", mode, rel: relPosix });

    const prevBest = bestDepth.get(key) ?? -1;
    if (depth > prevBest) {
      bestDepth.set(key, depth);
      if (depth > 0) queue.push({ abs, remaining: depth });
    }
  }

  let head = 0;
  while (head < queue.length) {
    const { abs, remaining } = queue[head++];
    if (remaining <= 0) continue;

    const nextRemaining = remaining === Infinity ? Infinity : remaining - 1;
    for (const spec of extractSpecifiers(abs)) {
      const depAbs = resolveSpecifier(spec, abs);
      if (!depAbs) continue;

      const depRel = toPosix(path.relative(ROOT, depAbs));
      const depKey = toKey(depRel);

      if (!emitted.has(depKey)) {
        emitted.add(depKey);
        orderedKeys.push(depKey);
        entries.set(depKey, { kind: "import", mode: IMPORT_MODE, rel: depRel });
      }

      const prevBest = bestDepth.get(depKey) ?? -1;
      if (nextRemaining > prevBest) {
        bestDepth.set(depKey, nextRemaining);
        if (nextRemaining > 0)
          queue.push({ abs: depAbs, remaining: nextRemaining });
      }
    }
  }

  const orderedOut = orderedKeys.map((k) => {
    const e = entries.get(k);
    return TAGGED ? `${e.kind}\t${e.mode}\t${e.rel}` : `${e.mode}\t${e.rel}`;
  });

  const addedCount = orderedOut.length - seedCount;
  if (!TAGGED && addedCount > 0) {
    process.stderr.write(
      `ℹ️  Resolved imports: +${addedCount} file(s) (total: ${orderedOut.length})\n`,
    );
  }

  process.stdout.write(orderedOut.join("\n") + (orderedOut.length ? "\n" : ""));
}

main();
