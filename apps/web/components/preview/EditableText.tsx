"use client";

import { useState, type CSSProperties } from "react";
import type { Run } from "@/lib/converters/document";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function toHtml(runs: Run[]): string {
  return runs
    .map(({ text, bold, italic, href }) => {
      let html = escape(text);
      if (italic) html = `<i>${html}</i>`;
      if (bold) html = `<b>${html}</b>`;
      // A span, not a link: clicking has to put the cursor there.
      return href ? `<span data-href="${escape(href)}" style="text-decoration:underline">${html}</span>` : html;
    })
    .join("");
}

/** Reads the field back, including what the browser's own bold and line breaks put in it. */
function toRuns(root: Node): Run[] {
  const runs: Run[] = [];
  const walk = (node: Node, look: Omit<Run, "text">) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.textContent) runs.push({ ...look, text: child.textContent });
        continue;
      }
      if (!(child instanceof HTMLElement)) continue;
      const tag = child.tagName;
      if (tag === "BR") {
        runs.push({ text: "\n" });
        continue;
      }
      if (/^(DIV|P)$/.test(tag) && runs.length) runs.push({ text: "\n" });
      walk(child, {
        ...look,
        ...((tag === "B" || tag === "STRONG") && { bold: true }),
        ...((tag === "I" || tag === "EM") && { italic: true }),
        ...(child.dataset.href && { href: child.dataset.href }),
      });
    }
  };
  walk(root, {});
  return runs;
}

/**
 * Text edited where it stands. The browser owns what is inside while someone
 * types; the starting text is only read once, so give it a new key to replace it.
 */
export default function EditableText({
  runs,
  label,
  rich = false,
  autoFocus = false,
  onChange,
  onBlur,
  className,
  style,
}: {
  runs: Run[];
  label: string;
  /** Keep bold and italic. Otherwise the field is plain text. */
  rich?: boolean;
  autoFocus?: boolean;
  onChange: (runs: Run[]) => void;
  onBlur: () => void;
  className?: string;
  style?: CSSProperties;
}) {
  const [html] = useState(() => ({ __html: toHtml(runs) }));
  return (
    <div
      ref={(node) => {
        if (autoFocus && node && !node.dataset.focused) {
          node.dataset.focused = "true";
          node.focus();
        }
      }}
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      tabIndex={0}
      contentEditable={rich ? true : "plaintext-only"}
      spellCheck
      dangerouslySetInnerHTML={html}
      onInput={(e) => onChange(toRuns(e.currentTarget))}
      onBlur={onBlur}
      onKeyDown={(e) => {
        // Otherwise browsers wrap each new line in a block of its own.
        if (rich && e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          document.execCommand("insertLineBreak");
        }
      }}
      onPaste={(e) => {
        // Text only: pasted fonts and colors would show here and not in the file.
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      onDrop={(e) => e.preventDefault()}
      className={className}
      style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", minHeight: "1.2em", ...style }}
    />
  );
}
