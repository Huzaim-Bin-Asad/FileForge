import { LINE_HEIGHT, MARGIN_POINTS, STYLE_FIELDS, plainStyle, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import { cn } from "@/lib/utils";

const MUTED = 0.55;
const TEXT_WIDTH = { narrow: 46, medium: 62, full: 80 } as const;

/** Lettered columns and numbered rows, with the header and stripes. */
function Sheet({ style: s }: { style: OutputStyle }) {
  const line = s.borders === "none" ? "#e3e6e4" : s.borderColor;
  const columns = [8, 34, 60];
  return (
    <>
      <path d="M0 0h96v7H0zM0 0h8v64H0z" fill="#eef1ef" />
      {[7, 18, 29, 40, 51].map((y, r) => (
        <g key={y}>
          <rect x="8" y={y} width="88" height="11" fill={r === 0 ? s.headerFill : s.banded && r % 2 === 0 ? s.bandFill : "#ffffff"} />
          {columns.map((x) => (
            <rect key={x} x={x + 4} y={y + 4.25} width={r === 0 ? 15 : 18} height="2.5" rx="1" fill={r === 0 ? s.headerText : s.textColor} opacity={r === 0 ? 1 : MUTED} />
          ))}
          <path d={`M8 ${y + 11}h88`} stroke={line} strokeWidth="0.75" />
        </g>
      ))}
      <path d="M8 0v64M34 0v64M60 0v64M86 0v64" stroke={s.borders === "all" ? line : "#e3e6e4"} strokeWidth="0.75" />
    </>
  );
}

/** A heading, text, a smaller heading and a list, in the page's own shape. */
function Page({ style: s, format }: { style: OutputStyle; format: StyledFormat }) {
  const web = format === "html";
  const sheet = web ? 96 : format === "epub" ? 50 : 58;
  const inset = STYLE_FIELDS[format].has("margins") ? MARGIN_POINTS[s.margins] / 9 : 6;
  const width = web ? TEXT_WIDTH[s.width] : sheet - inset * 2;
  const left = (96 - width) / 2;
  const gap = 3.1 * LINE_HEIGHT[s.spacing];
  const top = web ? 15 : 10;
  const line = (y: number, part: number, x = 0) => <rect x={left + x} y={y} width={(width - x) * part} height="1.8" rx="0.9" fill={s.textColor} opacity={MUTED} />;
  const second = top + 9 + gap * 3;
  return (
    <>
      {web ? (
        <>
          <path d="M0 0h96v8H0z" fill="#e6e9e7" />
          {[5, 10, 15].map((x) => (
            <circle key={x} cx={x} cy="4" r="1.3" fill="#9aa39e" />
          ))}
        </>
      ) : (
        <>
          <path d="M0 0h96v64H0z" fill="#e6e9e7" />
          <rect x={(96 - sheet) / 2} y="4" width={sheet} height="64" fill="#ffffff" />
          {format === "epub" ? <path d={`M${(96 - sheet) / 2} 4v60`} stroke={s.headingColor} strokeWidth="2.5" /> : null}
        </>
      )}
      <rect x={left} y={top} width={width * 0.6} height="4.5" rx="1" fill={s.headingColor} />
      {line(top + 8, 1)}
      {line(top + 8 + gap, 0.94)}
      {line(top + 8 + gap * 2, 0.7)}
      <rect x={left} y={second} width={width * 0.4} height="3" rx="1" fill={s.headingColor} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx={left + 1.2} cy={second + 6.9 + gap * i} r="1" fill={s.textColor} />
          {line(second + 6 + gap * i, 0.85 - i * 0.12, 5)}
        </g>
      ))}
    </>
  );
}

function Slide({ style: s }: { style: OutputStyle }) {
  return (
    <>
      <rect x="9" y="10" width="52" height="7" rx="1.5" fill={s.headingColor} />
      {[27, 37, 47].map((y, i) => (
        <g key={y}>
          <circle cx="11" cy={y + 1.5} r="1.5" fill={s.textColor} />
          <rect x="17" y={y} width={62 - i * 10} height="3" rx="1.5" fill={s.textColor} opacity="0.7" />
        </g>
      ))}
    </>
  );
}

/** A tiny file of the right kind in a style's look. `null` is plain output. */
export default function StyleThumb({ style, format, className }: { style: OutputStyle | null; format: StyledFormat; className?: string }) {
  const look = style ?? plainStyle(format);
  return (
    <svg
      viewBox="0 0 96 64"
      aria-hidden="true"
      className={cn("block w-full rounded-md border border-line", className)}
      style={{ background: STYLE_FIELDS[format].has("background") ? look.background : "#ffffff" }}
    >
      {format === "xlsx" ? <Sheet style={look} /> : format === "pptx" ? <Slide style={look} /> : <Page style={look} format={format} />}
    </svg>
  );
}
