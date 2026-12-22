/** @jsxImportSource react */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Sparkles,
} from "lucide-react";

export type LLMProviderId = "chatgpt" | "claude" | "perplexity" | "grok" | "t3";

export interface LLMProviderConfig {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  buildUrl: (prompt: string) => string;
}

/* ---------- Inline Brand Icons ---------- */

const ChatGPTIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.75 w-3.75 shrink-0 text-slate-800"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.65"
    aria-hidden="true"
  >
    {[0, 60, 120, 180, 240, 300].map((angle) => (
      <rect
        key={angle}
        x="8"
        y="2.5"
        width="6"
        height="12"
        rx="3"
        transform={`rotate(${angle} 12 12)`}
      />
    ))}
  </svg>
);

const ClaudeIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.75 w-3.75 shrink-0 text-[#D97757]"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    aria-hidden="true"
  >
    {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((angle, i) => (
      <line
        key={angle}
        x1="12"
        y1={i % 2 === 0 ? "3" : "5"}
        x2="12"
        y2="10.2"
        transform={`rotate(${angle} 12 12)`}
      />
    ))}
  </svg>
);

const PerplexityIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.75 w-3.75 shrink-0 text-[#20808D]"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 2.5v19" />
    <path d="M6.5 3.5L12 8.5l5.5-5v5.5H6.5z" />
    <path d="M4 9h16v6.5h-2.5" />
    <path d="M4 15.5h2.5" />
    <path d="M12 9l-5.5 4.8v6.7L12 15.5l5.5 5v-6.7L12 9z" />
  </svg>
);

const GrokIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.75 w-3.75 shrink-0 text-slate-900"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M17.8 6.8A8 8 0 1 0 19.6 12" />
    <path d="M4 20L20 4" />
  </svg>
);

const T3Icon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.75 w-3.75 shrink-0 text-[#A23B72]"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.5-5.5A8.5 8.5 0 1 1 21 12z" />
    <circle cx="9.2" cy="12" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="12" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

const DEFAULT_PROVIDERS: Record<LLMProviderId, LLMProviderConfig> = {
  chatgpt: {
    id: "chatgpt",
    label: "Open in ChatGPT",
    description: "Ask questions about this page",
    icon: <ChatGPTIcon />,
    buildUrl: (prompt) =>
      `https://chatgpt.com/?hints=search&q=${encodeURIComponent(prompt)}`,
  },
  claude: {
    id: "claude",
    label: "Open in Claude",
    description: "Ask questions about this page",
    icon: <ClaudeIcon />,
    buildUrl: (prompt) =>
      `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
  },
  perplexity: {
    id: "perplexity",
    label: "Open in Perplexity",
    description: "Search with this page as context",
    icon: <PerplexityIcon />,
    buildUrl: (prompt) =>
      `https://www.perplexity.ai/search?q=${encodeURIComponent(prompt)}`,
  },
  grok: {
    id: "grok",
    label: "Open in Grok",
    description: "Ask questions about this page",
    icon: <GrokIcon />,
    buildUrl: (prompt) => `https://grok.com/?q=${encodeURIComponent(prompt)}`,
  },
  t3: {
    id: "t3",
    label: "Open in T3 Chat",
    description: "Ask questions about this page",
    icon: <T3Icon />,
    buildUrl: (prompt) => `https://t3.chat/new?q=${encodeURIComponent(prompt)}`,
  },
};

/* ---------- DOM → Markdown Extractor ---------- */

const SKIP_TAGS = new Set(["script", "style", "svg", "button", "nav"]);
const BLOCK_TAGS = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "pre",
  "ul",
  "ol",
  "table",
  "blockquote",
  "div",
  "section",
  "article",
  "header",
  "footer",
  "aside",
]);

function domToMarkdown(root: Element): string {
  const serializeInline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || "").replace(/\s+/g, " ");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (el.hasAttribute("data-no-llm") || SKIP_TAGS.has(tag)) return "";

    if (tag === "code") {
      const text = (el.textContent || "").trim();
      return text ? `\`${text}\`` : "";
    }
    if (tag === "strong" || tag === "b") {
      const text = Array.from(el.childNodes)
        .map(serializeInline)
        .join("")
        .trim();
      return text ? `**${text}**` : "";
    }
    if (tag === "em" || tag === "i") {
      const text = Array.from(el.childNodes)
        .map(serializeInline)
        .join("")
        .trim();
      return text ? `*${text}*` : "";
    }
    if (tag === "a") {
      const href = el.getAttribute("href");
      const text = Array.from(el.childNodes)
        .map(serializeInline)
        .join("")
        .trim();
      if (!text) return "";
      if (!href || href.startsWith("#")) return text;
      const absolute = href.startsWith("/")
        ? `${window.location.origin}${href}`
        : href;
      return `[${text}](${absolute})`;
    }
    if (tag === "br") return "\n";

    return Array.from(el.childNodes).map(serializeInline).join("");
  };

  const serializeBlock = (node: Node): string[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || "").replace(/\s+/g, " ").trim();
      return text ? [text] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];

    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (el.hasAttribute("data-no-llm") || SKIP_TAGS.has(tag)) return [];

    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = serializeInline(el).trim();
      return text ? [`${"#".repeat(level)} ${text}`] : [];
    }
    if (tag === "pre") {
      const code = el.textContent?.trimEnd() || "";
      return code ? [`\`\`\`\n${code}\n\`\`\``] : [];
    }
    if (tag === "p") {
      const text = serializeInline(el).trim();
      return text ? [text] : [];
    }
    if (tag === "ul" || tag === "ol") {
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === "li")
        .map((li, i) => {
          const text = serializeInline(li).replace(/\s+/g, " ").trim();
          if (!text) return "";
          return tag === "ol" ? `${i + 1}. ${text}` : `- ${text}`;
        })
        .filter(Boolean);
      return items.length ? [items.join("\n")] : [];
    }
    if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr"))
        .map((tr) =>
          Array.from(tr.children).map((cell) =>
            serializeInline(cell).replace(/\|/g, "\\|").trim(),
          ),
        )
        .filter((r) => r.length > 0);
      if (!rows.length) return [];
      const [head, ...body] = rows;
      const sep = head.map(() => "---");
      return [
        [
          `| ${head.join(" | ")} |`,
          `| ${sep.join(" | ")} |`,
          ...body.map((r) => `| ${r.join(" | ")} |`),
        ].join("\n"),
      ];
    }
    if (tag === "blockquote") {
      const text = serializeInline(el).trim();
      return text ? [`> ${text}`] : [];
    }

    const hasBlockChildren = Array.from(el.children).some((c) =>
      BLOCK_TAGS.has(c.tagName.toLowerCase()),
    );
    if (!hasBlockChildren) {
      const text = serializeInline(el).trim();
      if (!text) return [];
      const cls = el.getAttribute("class") || "";
      if (cls.includes("font-mono") && !cls.includes("grid")) {
        return [`\`\`\`\n${(el.textContent || "").trim()}\n\`\`\``];
      }
      return [text];
    }

    return Array.from(el.childNodes).flatMap(serializeBlock);
  };

  return serializeBlock(root).join("\n\n").trim();
}

/* ---------- Component ---------- */

export interface CopyForLLMProps {
  title?: string;
  content?: string;
  markdownUrl?: string;
  contentSelector?: string;
  pageUrl?: string;
  prompt?: string;
  providers?: LLMProviderId[];
  customProviders?: LLMProviderConfig[];
  label?: string;
  allowDownload?: boolean;
  className?: string;
}

export default function CopyForLLM({
  title,
  content,
  markdownUrl,
  contentSelector = "main",
  pageUrl,
  prompt,
  providers = ["chatgpt", "claude", "perplexity", "grok"],
  customProviders = [],
  label = "Copy page",
  allowDownload = true,
  className = "",
}: CopyForLLMProps) {
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const resolvedProviders = useMemo(() => {
    const builtIn = providers
      .map((id) => DEFAULT_PROVIDERS[id])
      .filter(Boolean);
    return [...builtIn, ...customProviders];
  }, [providers, customProviders]);

  // Smooth enter / exit animation for dropdown
  useEffect(() => {
    if (open) {
      setRendered(true);
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    } else {
      setVisible(false);
      const timer = window.setTimeout(() => setRendered(false), 160);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  // Outside click & Escape handler
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const getMarkdown = async (): Promise<string> => {
    if (content) return content;

    if (markdownUrl) {
      const res = await fetch(markdownUrl);
      if (!res.ok) throw new Error("Failed to load Markdown");
      return await res.text();
    }

    const target = document.querySelector(contentSelector) || document.body;
    const body = domToMarkdown(target);
    const heading = title ? `# ${title}\n\n` : "";
    const source = `Source: ${pageUrl || window.location.href}\n\n`;
    return `${heading}${source}${body}`.trim();
  };

  const getPrompt = (): string => {
    if (prompt) return prompt;
    const url =
      pageUrl || (typeof window !== "undefined" ? window.location.href : "");
    const ref = markdownUrl
      ? new URL(markdownUrl, url || undefined).toString()
      : url;
    return `Read from ${ref} so I can ask questions about it.`;
  };

  const handleCopy = async () => {
    if (copying) return;
    setCopying(true);
    try {
      const md = await getMarkdown();
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setOpen(false);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("[CopyForLLM] Failed to copy:", err);
    } finally {
      setCopying(false);
    }
  };

  const handleDownload = async () => {
    try {
      const md = await getMarkdown();
      const slug = (title || document.title || "page")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug || "docs"}.md`;
      a.click();
      URL.revokeObjectURL(url);
      setOpen(false);
    } catch (err) {
      console.error("[CopyForLLM] Failed to download:", err);
    }
  };

  const handleOpenProvider = (provider: LLMProviderConfig) => {
    const targetUrl = provider.buildUrl(getPrompt());
    window.open(targetUrl, "_blank", "noopener,noreferrer");
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      data-no-llm
      className={`relative inline-flex items-stretch ${className}`}
    >
      {/* Main Copy Button */}
      <button
        type="button"
        onClick={handleCopy}
        disabled={copying}
        className={`inline-flex cursor-pointer items-center gap-2 rounded-l-lg border px-3 py-1.5 text-xs font-semibold shadow-sm transition-all duration-200 ease-out active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none md:text-sm ${
          copied
            ? "border-emerald-200 bg-emerald-50/80 text-emerald-700"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-indigo-600"
        }`}
      >
        <span className="relative flex h-3.75 w-3.75 items-center justify-center">
          <Copy
            size={15}
            className={`absolute transition-all duration-200 ease-out motion-reduce:transition-none ${
              copied
                ? "scale-50 -rotate-12 opacity-0"
                : "scale-100 rotate-0 opacity-100"
            }`}
          />
          <Check
            size={15}
            className={`absolute text-emerald-600 transition-all duration-200 ease-out motion-reduce:transition-none ${
              copied
                ? "scale-100 rotate-0 opacity-100"
                : "scale-50 rotate-12 opacity-0"
            }`}
          />
        </span>
        <span className="transition-opacity duration-150">
          {copied ? "Copied!" : copying ? "Copying..." : label}
        </span>
      </button>

      {/* Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More LLM options"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex cursor-pointer items-center justify-center rounded-r-lg border border-l-0 px-2 py-1.5 shadow-sm transition-all duration-200 ease-out active:scale-[0.96] motion-reduce:transition-none ${
          copied
            ? "border-emerald-200 bg-emerald-50/80 text-emerald-600"
            : open
              ? "border-slate-200 bg-slate-50 text-indigo-600"
              : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-indigo-600"
        }`}
      >
        <ChevronDown
          size={15}
          className={`transition-transform duration-200 ease-out motion-reduce:transition-none ${
            open ? "rotate-180" : "rotate-0"
          }`}
        />
      </button>

      {/* Animated Dropdown Menu */}
      {rendered && (
        <div
          role="menu"
          className={`absolute top-full left-0 z-50 mt-2 w-64 origin-top-left overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl transition-all duration-150 ease-out motion-reduce:transition-none sm:right-0 sm:left-auto sm:origin-top-right ${
            visible
              ? "translate-y-0 scale-100 opacity-100"
              : "-translate-y-1 scale-95 opacity-0"
          }`}
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleCopy}
            className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-slate-50"
          >
            <Copy size={15} className="mt-0.5 shrink-0 text-slate-500" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">{label}</p>
              <p className="text-[11px] text-slate-500">
                Copy page as Markdown for LLMs
              </p>
            </div>
          </button>

          {markdownUrl && (
            <a
              role="menuitem"
              href={markdownUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-slate-50"
            >
              <FileText size={15} className="mt-0.5 shrink-0 text-slate-500" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                  View as Markdown
                  <ExternalLink size={11} className="text-slate-400" />
                </p>
                <p className="text-[11px] text-slate-500">
                  Open raw Markdown file
                </p>
              </div>
            </a>
          )}

          {allowDownload && (
            <button
              type="button"
              role="menuitem"
              onClick={handleDownload}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-slate-50"
            >
              <Download size={15} className="mt-0.5 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">
                  Download Markdown
                </p>
                <p className="text-[11px] text-slate-500">
                  Save as a <code>.md</code> file
                </p>
              </div>
            </button>
          )}

          <div className="my-1 border-t border-slate-100" />

          {resolvedProviders.map((provider) => (
            <button
              key={provider.id}
              type="button"
              role="menuitem"
              onClick={() => handleOpenProvider(provider)}
              className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-indigo-50/60"
            >
              <span className="mt-0.5 flex h-3.75 w-3.75 shrink-0 items-center justify-center">
                {provider.icon ?? (
                  <Sparkles size={15} className="text-indigo-500" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                  {provider.label}
                  <ExternalLink size={11} className="text-slate-400" />
                </p>
                {provider.description && (
                  <p className="text-[11px] text-slate-500">
                    {provider.description}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
