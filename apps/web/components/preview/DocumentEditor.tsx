"use client";

import { memo, useState, type CSSProperties, type Dispatch, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import EditableText from "@/components/preview/EditableText";
import type { DraftAction, DraftBlock, DraftSection, DraftTable, DraftText } from "@/components/preview/draft";
import Button from "@/components/ui/Button";
import { FONTS, HEADING_SCALE, HTML_WIDTH, LINE_HEIGHT, MARGIN_POINTS, PAGE_POINTS, PLAIN_STYLE, STYLE_FIELDS, isStyledFormat, type OutputStyle } from "@/lib/converters/style";
import { plainText } from "@/lib/runs";
import { cn } from "@/lib/utils";

/** How many more blocks or rows each "Show more" adds. Thousands of fields at once would make typing lag. */
const STEP = 100;
const FIELD = "rounded-sm hover:outline-1 hover:outline-dashed hover:outline-current focus:outline-2 focus:outline-offset-2 focus:outline-ember-deep";

interface Shared {
  section: number;
  dispatch: Dispatch<DraftAction>;
  look: OutputStyle;
  /** Given to fields so undo can redraw them. */
  revision: number;
}

/** Screen pixels to a point. */
const PX = 1.3;
const SHEET = "bg-(--paper) px-4 pt-10 pb-8 shadow-sm ring-1 ring-line-strong sm:px-(--margin)";

/** How wide the page is on screen, so it looks like the real thing. */
function pageSize(format: string, look: OutputStyle): { width: string; margin: number } {
  if (format === "docx" || format === "pdf") return { width: `${PAGE_POINTS[look.pageSize][0] * PX}px`, margin: MARGIN_POINTS[look.margins] * PX };
  if (format === "html") return { width: look.width === "full" ? "100%" : `calc(${HTML_WIDTH[look.width]} + 4rem)`, margin: 32 };
  if (format === "xlsx") return { width: "100%", margin: 24 };
  if (format === "pptx") return { width: "60rem", margin: 48 };
  return { width: "46rem", margin: 40 };
}

/** Actions for a block, shown while it is hovered or being edited. */
function Tools({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute -top-9 right-0 z-10 flex gap-0.5 rounded-lg border border-line bg-surface-elevated p-0.5 font-sans opacity-0 shadow-lg transition-opacity group-focus-within/block:pointer-events-auto group-focus-within/block:opacity-100">
      {children}
    </div>
  );
}

function Tool({ label, Icon, onClick, children }: { label: string; Icon: typeof Plus; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-[13px] leading-none font-medium text-ink hover:bg-hover"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </button>
  );
}

const TextBlock = memo(function TextBlock({ block, number, section, dispatch, look, revision, added }: Shared & { block: DraftText; number: number; added: boolean }) {
  const heading = block.type === "heading";
  const mark = block.type === "item" ? (block.ordered ? `${block.index}.` : "•") : null;
  const isNew = block.from === null;
  const css: CSSProperties = heading
    ? { color: look.headingColor, fontWeight: 700, fontSize: `${HEADING_SCALE[block.level - 1]}em`, lineHeight: 1.25 }
    : block.type === "paragraph" && block.pre
      ? { fontFamily: FONTS.courier.css }
      : {};
  return (
    <div className="group/block relative my-[0.5em]" style={block.type === "item" ? { paddingLeft: `${block.depth * 1.5}em` } : undefined}>
      <div className="flex gap-[0.6em]">
        {mark ? <span aria-hidden="true">{mark}</span> : null}
        <EditableText
          key={revision}
          runs={block.runs}
          rich
          autoFocus={added}
          label={`${heading ? "Heading" : block.type === "item" ? "List item" : "Paragraph"} ${number}`}
          onChange={(runs) => dispatch({ type: "text", section, block: block.id, runs })}
          onBlur={() => dispatch({ type: "pause" })}
          className={cn(FIELD, "min-w-0 flex-1", isNew && !plainText(block.runs) && "outline-1 outline-dashed outline-current")}
          style={css}
        />
      </div>
      <Tools>
        <Tool label={`Add a paragraph after block ${number}`} Icon={Plus} onClick={() => dispatch({ type: "addAfter", section, block: block.id })}>
          Text below
        </Tool>
        <Tool label={`Remove block ${number}`} Icon={Trash2} onClick={() => dispatch({ type: "remove", section, block: block.id })}>
          Remove
        </Tool>
      </Tools>
    </div>
  );
});

const TableBlock = memo(function TableBlock({ block, number, section, dispatch, look, revision }: Shared & { block: DraftTable; number: number }) {
  const [shown, setShown] = useState(STEP);
  const [focusedRow, setFocusedRow] = useState<number | null>(null);
  const header = block.header || (look.firstRowHeader && block.rows.length > 1);
  const rowIndex = block.rows.findIndex((r) => r.id === focusedRow);
  const row = rowIndex < 0 ? block.rows[0] : block.rows[rowIndex];
  const line = `1px solid ${look.borderColor}`;
  const unseen = block.totalRows - block.seen;
  return (
    <div className="group/block relative my-[0.8em]">
      <div className="overflow-x-auto p-0.5">
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <tbody>
            {block.rows.slice(0, shown).map((r, i) => {
              const isHeader = header && i === 0;
              const band = look.banded && (i - (header ? 1 : 0)) % 2 === 1;
              return (
                <tr key={r.id} onFocus={() => setFocusedRow(r.id)}>
                  {r.cells.map((cell, c) => (
                    <td
                      key={c}
                      style={{
                        background: isHeader ? look.headerFill : band ? look.bandFill : undefined,
                        color: isHeader ? look.headerText : undefined,
                        fontWeight: isHeader ? 700 : 400,
                        padding: "0.35em 0.6em",
                        verticalAlign: "top",
                        minWidth: "5em",
                        ...(look.borders === "all" ? { border: line } : look.borders === "rows" ? { borderBottom: line } : {}),
                      }}
                    >
                      <EditableText
                        key={revision}
                        runs={[{ text: cell }]}
                        label={`Table ${number}, row ${i + 1}, column ${c + 1}`}
                        onChange={(runs) => dispatch({ type: "cell", section, block: block.id, row: r.id, column: c, text: plainText(runs) })}
                        onBlur={() => dispatch({ type: "pause" })}
                        className={FIELD}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {block.rows.length > shown ? (
        <Button variant="secondary" size="sm" className="mt-2 font-sans" onClick={() => setShown((n) => n + STEP)}>
          Show more rows ({(block.rows.length - shown).toLocaleString("en-US")} left)
        </Button>
      ) : unseen > 0 ? (
        <p className="mt-2 text-sm opacity-75">{unseen.toLocaleString("en-US")} more rows are too many to show here. They’ll be in your file unchanged.</p>
      ) : null}
      <Tools>
        {row ? (
          <>
            <Tool label={`Add a row after row ${Math.max(rowIndex, 0) + 1} of table ${number}`} Icon={Plus} onClick={() => dispatch({ type: "addRow", section, block: block.id, row: row.id })}>
              Row
            </Tool>
            {block.rows.length > 1 ? (
              <Tool label={`Remove row ${Math.max(rowIndex, 0) + 1} of table ${number}`} Icon={Trash2} onClick={() => dispatch({ type: "removeRow", section, block: block.id, row: row.id })}>
                Row
              </Tool>
            ) : null}
          </>
        ) : null}
        <Tool label={`Add a paragraph after table ${number}`} Icon={Plus} onClick={() => dispatch({ type: "addAfter", section, block: block.id })}>
          Text below
        </Tool>
        <Tool label={`Remove table ${number}`} Icon={Trash2} onClick={() => dispatch({ type: "remove", section, block: block.id })}>
          Table
        </Tool>
      </Tools>
    </div>
  );
});

function SectionEditor({ section, index, format, added, ...shared }: Omit<Shared, "section"> & { section: DraftSection; index: number; format: string; added: number | null }) {
  const [shown, setShown] = useState(STEP);
  const { dispatch, look, revision } = shared;
  const unseen = section.totalBlocks - section.seen;
  const kind = format === "xlsx" ? "Sheet" : format === "pptx" ? "Slide" : "Section";
  return (
    <section aria-label={section.title || `${kind} ${index + 1}`} className={format === "pptx" ? cn(SHEET, "mb-5 sm:aspect-video sm:h-auto") : cn(index > 0 && "mt-[2em] border-t border-dashed border-current/30 pt-[1.5em]")}>
      {section.title !== undefined ? (
        <div className={cn(format === "xlsx" && "mb-[0.8em] inline-block max-w-full rounded-md border border-current/30 px-[0.7em] py-[0.2em]")}>
          <EditableText
            key={revision}
            runs={[{ text: section.title }]}
            label={`${kind} ${index + 1} title`}
            onChange={(runs) => dispatch({ type: "title", section: index, text: plainText(runs) })}
            onBlur={() => dispatch({ type: "pause" })}
            className={FIELD}
            style={{ color: look.headingColor, fontWeight: 700, lineHeight: 1.25, fontSize: format === "xlsx" ? undefined : `${HEADING_SCALE[0]}em` }}
          />
        </div>
      ) : null}
      {section.blocks.slice(0, shown).map((block: DraftBlock, i) =>
        block.type === "table" ? (
          <TableBlock key={block.id} block={block} number={i + 1} section={index} {...shared} />
        ) : (
          <TextBlock key={block.id} block={block} number={i + 1} section={index} added={block.id === added} {...shared} />
        )
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 font-sans">
        {section.blocks.length > shown ? (
          <Button variant="secondary" size="sm" onClick={() => setShown((n) => n + STEP)}>
            Show more ({(section.blocks.length - shown).toLocaleString("en-US")} left)
          </Button>
        ) : unseen > 0 ? (
          <p className="text-sm opacity-75">The rest is too long to show here. It’ll be in your file unchanged.</p>
        ) : section.blocks.length === 0 ? (
          <Button variant="secondary" size="sm" onClick={() => dispatch({ type: "addAfter", section: index, block: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add text
          </Button>
        ) : null}
      </div>
    </section>
  );
}

/** The converted document, in its style, with every piece of text editable in place. */
export default function DocumentEditor({
  sections,
  format,
  style,
  revision,
  added,
  dispatch,
}: {
  sections: DraftSection[];
  format: string;
  /** Null for plain output. */
  style: OutputStyle | null;
  revision: number;
  added: number | null;
  dispatch: Dispatch<DraftAction>;
}) {
  const [shown, setShown] = useState(20);
  const look = style ?? PLAIN_STYLE;
  const has = (field: keyof OutputStyle) => isStyledFormat(format) && STYLE_FIELDS[format].has(field);
  const textOnly = !isStyledFormat(format);
  const page = pageSize(format, look);
  return (
    <div
      className={cn("mx-auto", format !== "pptx" && cn(SHEET, "min-h-[70dvh]"))}
      style={{
        "--paper": has("background") ? look.background : "#ffffff",
        "--margin": `${page.margin}px`,
        maxWidth: page.width,
        color: look.textColor,
        fontFamily: textOnly ? FONTS.courier.css : FONTS[look.font].css,
        fontSize: has("fontSize") ? look.fontSize * PX : 15,
        lineHeight: has("spacing") ? LINE_HEIGHT[look.spacing] : 1.45,
      } as CSSProperties}
    >
      {sections.slice(0, shown).map((section, i) => (
        <SectionEditor key={i} section={section} index={i} format={format} look={look} revision={revision} added={added} dispatch={dispatch} />
      ))}
      {sections.length > shown ? (
        <Button variant="secondary" size="sm" className="mt-4 font-sans" onClick={() => setShown((n) => n + 20)}>
          Show more ({sections.length - shown} left)
        </Button>
      ) : null}
    </div>
  );
}
