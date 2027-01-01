"use client";

import { useId, useState } from "react";
import { isValidHex } from "@/lib/appearance";
import { cn } from "@/lib/utils";

function withHash(text: string): string {
  const trimmed = text.trim();
  return trimmed && !trimmed.startsWith("#") ? `#${trimmed}` : trimmed;
}

/**
 * A hex color typed by hand. What's typed stays here until it is a complete
 * color; only then does `onChange` fire. The draft belongs to the value it was
 * typed over, so choosing a preset replaces it.
 */
export default function HexField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const noteId = useId();
  const [draft, setDraft] = useState<{ text: string; over: string } | null>(null);
  const [left, setLeft] = useState(false);
  const text = draft?.over === value ? draft.text : value;
  const invalid = left && text !== value && !isValidHex(text);

  function type(next: string) {
    const hex = withHash(next);
    setLeft(false);
    if (isValidHex(hex)) {
      setDraft({ text: next, over: hex });
      onChange(hex);
    } else {
      setDraft({ text: next, over: value });
    }
  }

  function settle() {
    // Clearing the field, or leaving off the "#", settles on the color in use.
    if (!text.trim() || withHash(text) === value) setDraft(null);
    else setLeft(true);
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        type="text"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? noteId : undefined}
        value={text}
        onChange={(e) => type(e.target.value)}
        onBlur={settle}
        placeholder="#RRGGBB"
        spellCheck={false}
        autoComplete="off"
        maxLength={9}
        className={cn(
          "min-h-10 w-full rounded-lg border bg-surface-elevated px-3 font-mono text-sm text-ink",
          invalid ? "border-danger" : "border-line-strong"
        )}
      />
      {invalid ? (
        <p id={noteId} role="alert" className="mt-1 text-sm text-danger">
          Use six digits, like #CF3109.
        </p>
      ) : null}
    </div>
  );
}
