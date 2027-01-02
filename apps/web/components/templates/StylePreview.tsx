import type { CSSProperties } from "react";
import { LINE_HEIGHT, STYLE_FIELDS, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import { screenFont } from "@/lib/screenFonts";
import { cn } from "@/lib/utils";

const ROWS = [
  ["Region", "Orders", "Total"],
  ["North", "128", "4,210"],
  ["South", "96", "3,875"],
  ["East", "141", "5,032"],
  ["West", "73", "2,460"],
];
const PADDING = { narrow: "1rem", normal: "1.6rem", wide: "2.4rem" };
const WIDTH = { narrow: "70%", medium: "86%", full: "100%" };

const TITLES: Record<StyledFormat, string> = {
  xlsx: "Quarterly sales",
  docx: "Spring newsletter",
  pdf: "Spring newsletter",
  pptx: "What we learned this spring",
  html: "Spring newsletter",
  epub: "Chapter one",
};
const BULLETS = ["Two new gardens opened", "Volunteers doubled since March", "Summer plans are underway"];

/** Sample content of the format's own kind. Close to the real file, which may wrap text and size columns differently. */
export default function StylePreview({ style, format, withTable = false }: { style: OutputStyle; format: StyledFormat; /** Show a table too, while its settings are open. */ withTable?: boolean }) {
  const has = (field: keyof OutputStyle) => STYLE_FIELDS[format].has(field);
  const size = has("fontSize") ? style.fontSize * 1.1 : 13;
  const line = `1px solid ${style.borderColor}`;
  const sheet = format === "xlsx";
  const cell = (r: number): CSSProperties => {
    const header = style.firstRowHeader && r === 0;
    const band = style.banded && (r - (style.firstRowHeader ? 1 : 0)) % 2 === 1;
    return {
      background: header ? style.headerFill : band ? style.bandFill : undefined,
      color: header ? style.headerText : undefined,
      fontWeight: header ? 700 : 400,
      textAlign: "left",
      padding: sheet ? "0.15em 0.5em" : "0.35em 0.6em",
      ...(style.borders === "all" ? { border: line } : style.borders === "rows" ? { borderBottom: line } : {}),
    };
  };

  return (
    <div
      role="img"
      aria-label="Preview of a sample file in this style"
      className={cn("overflow-hidden rounded-lg border border-line-strong", format === "pptx" && "aspect-video")}
      style={{
        background: has("background") ? style.background : "#ffffff",
        color: style.textColor,
        fontFamily: screenFont(style.font),
        fontSize: size,
        lineHeight: has("spacing") ? LINE_HEIGHT[style.spacing] : 1.35,
        padding: has("margins") ? PADDING[style.margins] : "1.1rem",
      }}
    >
      <div style={{ maxWidth: has("width") ? WIDTH[style.width] : undefined, margin: "0 auto" }}>
        <p style={{ color: style.headingColor, fontWeight: 700, fontSize: sheet ? "1.3em" : "1.7em", lineHeight: 1.25, marginBottom: "0.5em" }}>{TITLES[format]}</p>
        {sheet ? null : (
          <>
            {format === "pptx" ? null : (
              <>
                <p>It has been a busy few months, and the first results are in. Here is what changed and what comes next.</p>
                <p style={{ color: style.headingColor, fontWeight: 700, fontSize: "1.25em", lineHeight: 1.25, margin: "0.8em 0 0.3em" }}>Highlights</p>
              </>
            )}
            <ul style={{ listStyle: "disc", paddingLeft: "1.4em", marginBottom: withTable ? "0.9em" : 0 }}>
              {(format === "pptx" && withTable ? BULLETS.slice(0, 1) : BULLETS).map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </>
        )}
        {sheet || withTable ? (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <tbody>
              {(format === "pptx" ? ROWS.slice(0, 3) : ROWS).map((row, r) => (
                <tr key={row[0]}>
                  {row.map((text) => (
                    <td key={text} style={cell(r)}>
                      {text}
                      {sheet && style.filters && style.firstRowHeader && r === 0 ? <span style={{ float: "right", fontSize: "0.7em" }}>▼</span> : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {has("pageNumbers") && style.pageNumbers ? <p style={{ textAlign: "center", fontSize: 9, marginTop: "1.5em" }}>1 / 3</p> : null}
      </div>
    </div>
  );
}
