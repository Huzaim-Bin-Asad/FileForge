"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { highlightLine, type TokenKind } from "@/lib/highlight";
import { cn } from "@/lib/utils";

const COLORS: Record<TokenKind, string> = {
  comment: "text-code-comment",
  string: "text-code-string",
  key: "text-code-key",
  command: "font-semibold text-code-command",
  flag: "text-code-flag",
  variable: "text-code-variable",
  url: "text-code-url",
  number: "text-code-flag",
};

/** A copyable snippet. `code` is what gets copied, so it's always exactly what's shown. */
export default function CodeBlock({
  title,
  code,
  className,
}: {
  title: string;
  code: string;
  className?: string;
}) {
  const lines = code.split("\n");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2000);
  }

  return (
    <figure className={cn("min-w-0 overflow-hidden rounded-xl bg-code text-code-ink", className)}>
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/15 py-1 pr-2 pl-4 sm:py-2 sm:pl-5 text-sm font-medium">
        {title}
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy: ${title}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 font-medium hover:bg-white/10 focus-visible:outline-white"
        >
          {state === "copied" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          <span aria-live="polite">
            {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : "Copy"}
          </span>
        </button>
      </figcaption>
      {/* Focusable so a keyboard can scroll a long line into view. */}
      <pre tabIndex={0} className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-[1.7] sm:p-5 sm:text-[14px] sm:leading-[1.8] lg:wrap-anywhere lg:whitespace-pre-wrap focus-visible:-outline-offset-2 focus-visible:outline-white">
        <code className={cn(lines.length > 1 && "numbered")}>
          {lines.map((line, i) => (
            <span key={i} className="line">
              {highlightLine(line).map((t, j) => (
                <span key={j} className={t.kind && COLORS[t.kind]}>
                  {t.text}
                </span>
              ))}
              {i < lines.length - 1 ? "\n" : null}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}
