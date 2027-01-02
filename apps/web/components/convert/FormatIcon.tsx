import { normalizeExtension } from "@/lib/converters/catalog";
import { cn } from "@/lib/utils";
import { FORMAT_NAMES } from "@/lib/tools";

const COLORS: Record<string, string> = {
  pdf: "var(--fmt-pdf)",
  docx: "var(--fmt-docx)",
  xlsx: "var(--fmt-xlsx)",
  pptx: "var(--fmt-pptx)",
  md: "var(--fmt-md)",
  html: "var(--fmt-html)",
  txt: "var(--fmt-txt)",
  epub: "var(--fmt-epub)",
  jpg: "var(--fmt-jpg)",
};

const colorFor = (ext: string) => COLORS[normalizeExtension(ext)] ?? "var(--fmt-txt)";

/** The file type as a small colored label. The extension is real text, so color is never the only cue. */
export function FormatTag({ ext, className }: { ext: string; className?: string }) {
  return (
    <span
      style={{ backgroundColor: colorFor(ext) }}
      className={cn(
        "type-narrow inline-grid h-5.5 w-10 shrink-0 place-items-center rounded-[3px] text-xs font-bold tracking-wide text-white uppercase",
        className
      )}
    >
      {ext.slice(0, 5)}
    </span>
  );
}

/** "PDF → DOCX" as a pair of tags. */
export function FormatPair({ from, to, className }: { from: string; to: string; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5", className)}>
      <FormatTag ext={from} className="relative z-1" />
      <svg viewBox="0 0 12 8" className="pair-arrow h-2 w-3 text-ink-muted" aria-label="to" role="img">
        <path d="M0 4h10M7 1l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <FormatTag ext={to} className="pair-to" />
    </span>
  );
}

/** A folded-corner sheet in the format's color, for places with room to show one. */
export default function FormatIcon({ ext, className }: { ext: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 40 50"
      className={cn("h-14 w-auto shrink-0", className)}
      role="img"
      aria-label={`${FORMAT_NAMES[ext] ?? ext.toUpperCase()} file`}
    >
      <path d="M4 0h23l13 13v33a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Z" fill={colorFor(ext)} />
      <path d="M27 0l13 13H30a3 3 0 0 1-3-3V0Z" fill="#fff" fillOpacity=".45" />
      <text
        x="20"
        y="38"
        textAnchor="middle"
        fill="#fff"
        fontSize="13.5"
        fontWeight="700"
        className="type-narrow"
      >
        {ext.slice(0, 5).toUpperCase()}
      </text>
    </svg>
  );
}
