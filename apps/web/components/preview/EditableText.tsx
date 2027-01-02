"use client";

import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { selectIn, selectionIn, toHtml, toRuns } from "@/components/preview/richText";
import type { Run } from "@/lib/converters/document";
import { plainText, sliceRuns } from "@/lib/runs";

/** What a field that is one block of a document does with keys that reach past it. */
export interface BlockKeys {
  onSplit?: (before: Run[], after: Run[]) => void;
  onMerge?: (direction: "up" | "down") => void;
  /** A slash typed in an empty line, which asks what else can go there. */
  onSlash?: () => void;
}

/** Moves the cursor to the field before or after this one. */
function step(field: HTMLElement, by: 1 | -1): boolean {
  const fields = [...(field.closest("main")?.querySelectorAll<HTMLElement>('[contenteditable][role="textbox"]') ?? [])];
  const next = fields[fields.indexOf(field) + by];
  if (!next) return false;
  selectIn(next, by === 1 ? 0 : Infinity);
  next.scrollIntoView({ block: "nearest" });
  return true;
}

/**
 * Text edited where it stands. The browser owns what is inside while someone
 * types; the starting text is only read once, so give it a new key to replace it.
 */
export default function EditableText({
  runs,
  label,
  block,
  rich = false,
  placeholder,
  caret = null,
  onChange,
  onBlur,
  onSplit,
  onMerge,
  onSlash,
  className,
  style,
}: BlockKeys & {
  runs: Run[];
  label: string;
  /** Which block this is the text of, for the formatting bar. */
  block?: number;
  /** Keep bold, colors and the like. Otherwise the field is plain text. */
  rich?: boolean;
  /** Shown while it is empty. */
  placeholder?: string;
  /** Starts with the cursor here. */
  caret?: number | null;
  onChange: (runs: Run[]) => void;
  onBlur: () => void;
  className?: string;
  style?: CSSProperties;
}) {
  const [html] = useState(() => ({ __html: toHtml(runs) }));

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing) return;
    const field = e.currentTarget;
    if (e.key === "/" && onSlash && !field.textContent) {
      e.preventDefault();
      onSlash();
      return;
    }
    if (e.key === "Enter" && (rich || onSplit)) {
      e.preventDefault();
      const at = selectionIn(field);
      if (!onSplit || e.shiftKey || !at) {
        // Otherwise browsers wrap each new line in a block of its own.
        document.execCommand("insertLineBreak");
        return;
      }
      const all = toRuns(field);
      onSplit(sliceRuns(all, 0, at.from), sliceRuns(all, at.to));
      return;
    }
    const back = e.key === "Backspace" || e.key === "ArrowUp" || e.key === "ArrowLeft";
    const forward = e.key === "Delete" || e.key === "ArrowDown" || e.key === "ArrowRight";
    if ((!back && !forward) || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
    const at = selectionIn(field);
    if (!at || at.from !== at.to || at.from !== (back ? 0 : plainText(toRuns(field)).length)) return;
    if (e.key === "Backspace" || e.key === "Delete") {
      if (!onMerge) return;
      e.preventDefault();
      onMerge(back ? "up" : "down");
    } else if (step(field, back ? -1 : 1)) e.preventDefault();
  }

  return (
    <div
      ref={(node) => {
        if (caret !== null && node && !node.dataset.focused) {
          node.dataset.focused = "true";
          selectIn(node, caret);
          node.scrollIntoView({ block: "nearest" });
        }
      }}
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      aria-placeholder={placeholder}
      data-placeholder={placeholder}
      data-block={block}
      tabIndex={0}
      contentEditable={rich ? true : "plaintext-only"}
      spellCheck
      dangerouslySetInnerHTML={html}
      onInput={(e) => {
        const field = e.currentTarget;
        // Safari leaves a line break behind when the last letter goes, and then it isn't empty.
        if (field.childNodes.length === 1 && field.firstChild instanceof HTMLBRElement) field.replaceChildren();
        onChange(toRuns(field));
      }}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      onPaste={(e) => {
        // Pictures are taken by the page around it.
        if (e.clipboardData.files.length && !e.clipboardData.getData("text/plain")) return;
        // Text only: pasted fonts and colors would show here and not in the file.
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      // Text dragged in from elsewhere would bring its own look along.
      onDrop={(e) => e.preventDefault()}
      className={className}
      style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", minHeight: "1.2em", ...style }}
    />
  );
}
