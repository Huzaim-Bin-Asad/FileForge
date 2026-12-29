"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** A copyable snippet. `code` is what gets copied, so it's always exactly what's shown. */
export default function CodeBlock({ title, code }: { title: string; code: string }) {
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
    <figure className="min-w-0 overflow-hidden rounded-xl bg-code text-code-ink">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/15 py-1.5 pr-2 pl-4 text-sm">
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
      <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed focus-visible:-outline-offset-2 focus-visible:outline-white">
        <code>{code}</code>
      </pre>
    </figure>
  );
}
