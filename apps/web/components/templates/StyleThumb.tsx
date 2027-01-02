import { STYLE_FIELDS, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import { cn } from "@/lib/utils";

const PLAIN = { heading: "#333333", text: "#333333", page: "#ffffff", header: "#ffffff", headerText: "#333333", band: "#ffffff", line: "#bbbbbb" };

/** A tiny page in a style's colors: a title, two lines of text and a table. `null` is plain output. */
export default function StyleThumb({ style, format, className }: { style: OutputStyle | null; format: StyledFormat; className?: string }) {
  const c = style
    ? {
        heading: style.headingColor,
        text: style.textColor,
        page: STYLE_FIELDS[format].has("background") ? style.background : "#ffffff",
        header: style.headerFill,
        headerText: style.headerText,
        band: style.banded ? style.bandFill : "transparent",
        line: style.borders === "none" ? "transparent" : style.borderColor,
      }
    : PLAIN;
  const grid = !style || style.borders === "all";
  return (
    <svg viewBox="0 0 96 64" aria-hidden="true" className={cn("block w-full rounded-md border border-line", className)} style={{ background: c.page }}>
      <rect x="9" y="8" width="40" height="5" rx="1" fill={c.heading} />
      <rect x="9" y="17" width="74" height="2" rx="1" fill={c.text} opacity="0.55" />
      <rect x="9" y="21.5" width="60" height="2" rx="1" fill={c.text} opacity="0.55" />
      <rect x="9" y="29" width="78" height="7" fill={c.header} />
      <rect x="9" y="43" width="78" height="7" fill={c.band} />
      {[36, 43, 50, 57].map((y) => (
        <path key={y} d={`M9 ${y}h78`} stroke={c.line} strokeWidth="0.75" />
      ))}
      {grid ? <path d="M9 29h78v28H9zM35 29v28M61 29v28" fill="none" stroke={c.line} strokeWidth="0.75" /> : null}
      {[12, 38, 64].map((x) => (
        <g key={x}>
          <rect x={x} y="31.5" width="14" height="2" rx="1" fill={c.headerText} />
          {[38.5, 45.5, 52.5].map((y) => (
            <rect key={y} x={x} y={y} width="17" height="2" rx="1" fill={c.text} opacity="0.55" />
          ))}
        </g>
      ))}
    </svg>
  );
}
