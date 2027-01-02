"use client";

import { memo, useRef, useState, type CSSProperties, type Dispatch, type FocusEvent, type MouseEvent } from "react";
import { Check, Plus } from "lucide-react";
import { BlockFrame, FIELD, LINE, STEP, blockName, type BlockPosition, type Shared } from "@/components/preview/blockTools";
import { hasText, type Caret, type DraftAction, type DraftBlock, type DraftSection, type DraftTable, type DraftText } from "@/components/preview/draft";
import { useEditor, type Place } from "@/components/preview/editorContext";
import { linesTo, placeFor } from "@/components/preview/clickToType";
import EditableText from "@/components/preview/EditableText";
import ImageBlock from "@/components/preview/ImageBlock";
import { INSERTS } from "@/components/preview/InsertPanel";
import SheetGrid from "@/components/preview/SheetGrid";
import Button from "@/components/ui/Button";
import { NUMBER_PLACES, insertsFor, markingFor, type Extras } from "@/lib/converters/extras";
import { HEADING_SCALE, HTML_WIDTH, LINE_HEIGHT, MARGIN_POINTS, PAGE_POINTS, STYLE_FIELDS, headingLook, isStyledFormat, plainStyle, type OutputStyle } from "@/lib/converters/style";
import { plainText } from "@/lib/runs";
import { screenFont } from "@/lib/screenFonts";
import { cn } from "@/lib/utils";

/** Screen pixels to a point. */
const PX = 1.3;
const SHEET = "bg-(--paper) px-4 pt-10 pb-8 shadow-sm ring-1 ring-line-strong sm:px-(--margin)";

/** How wide the page is on screen, so it looks like the real thing. */
function pageSize(format: string, look: OutputStyle, plain: boolean, landscape = false): { width: string; margin: number } {
  if (format === "docx" || format === "pdf") return { width: `${PAGE_POINTS[look.pageSize][landscape ? 1 : 0] * PX}px`, margin: (plain && format === "docx" ? 72 : MARGIN_POINTS[look.margins]) * PX };
  if (format === "html") return { width: look.width === "full" ? "100%" : `calc(${HTML_WIDTH[look.width]} + 4rem)`, margin: 32 };
  if (format === "xlsx") return { width: "100%", margin: 24 };
  if (format === "pptx") return { width: "60rem", margin: 48 };
  return { width: "46rem", margin: 40 };
}

type BlockProps<T extends DraftBlock> = Shared & BlockPosition & { block: T; /** Where the cursor starts, when it goes here next. */ caret: number | null };

/** Shortcuts to what else an empty line can become. */
function QuickAdd({ place, dispatch }: { place: Place; dispatch: Dispatch<DraftAction> }) {
  const { format, setInsertAt, addPictures } = useEditor();
  const files = useRef<HTMLInputElement>(null);
  const button = "grid h-8 w-8 place-items-center rounded-md text-ink-muted hover:bg-hover hover:text-ink";
  const [Picture, Table] = [INSERTS.image.Icon, INSERTS.table.Icon];
  return (
    <div
      role="group"
      aria-label="Add here instead"
      onMouseDown={(e) => e.preventDefault()}
      className="absolute top-1/2 right-0 z-5 hidden -translate-y-1/2 rounded-lg bg-surface-elevated ring-1 ring-line group-focus-within/block:flex"
    >
      {insertsFor(format).includes("image") ? (
        <button type="button" aria-label="Add a picture here" title="Picture" className={button} onClick={() => files.current?.click()}>
          <Picture className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" aria-label="Add a table here" title="Table" className={button} onClick={() => dispatch({ type: "insert", ...place, blocks: [{ type: "table", rows: Array.from({ length: 3 }, () => ["", "", ""]) }] })}>
        <Table className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label="More to add here" title="More" className={button} onClick={() => setInsertAt(place)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
      <input
        ref={files}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Choose pictures for this line"
        onChange={(e) => {
          const chosen = [...(e.target.files ?? [])];
          e.target.value = "";
          if (chosen.length) void addPictures(chosen, place);
        }}
      />
    </div>
  );
}

const TextBlock = memo(function TextBlock({ look, plain, format, revision, caret, rich, ...position }: BlockProps<DraftText> & { rich: boolean; plain: boolean; format: string }) {
  const { block, section, name, dispatch } = position;
  const { setInsertAt } = useEditor();
  const place: Place = { section, block: block.id, side: "below", replace: true };
  const empty = block.type === "paragraph" && !block.quote && !block.pre && !plainText(block.runs);
  const on = { section, block: block.id };
  const heading = block.type === "heading";
  const title = heading ? headingLook(format, plain ? null : look, block.level) : null;
  const css: CSSProperties = title
    ? {
        color: look.headingColor,
        fontFamily: screenFont(title.font),
        fontWeight: title.bold ? 700 : 400,
        fontSize: `${format === "pptx" ? HEADING_SCALE[0] : title.points / look.fontSize}em`,
        lineHeight: 1.25,
      }
    : block.type === "paragraph" && block.pre
      ? { fontFamily: screenFont("courier") }
      : {};
  return (
    <BlockFrame {...position} className="my-[0.5em]">
      <div
        className={cn("flex gap-[0.6em]", block.type === "paragraph" && block.quote && "border-l-3 pl-[0.9em]")}
        style={{ paddingLeft: block.type === "item" ? `${block.depth * 1.5}em` : undefined, borderColor: look.borderColor }}
      >
        {block.type !== "item" ? null : block.checked !== undefined ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={block.checked}
            aria-label={`Done: ${name}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => dispatch({ type: "check", ...on })}
            // Reaches past the box, so it is easier to tap.
            className="relative mt-[0.25em] grid h-[1em] w-[1em] shrink-0 place-items-center rounded-[2px] border border-current after:absolute after:-inset-1.5"
          >
            {block.checked ? <Check className="h-[0.9em] w-[0.9em]" strokeWidth={3} aria-hidden="true" /> : null}
          </button>
        ) : (
          <span data-mark="" aria-hidden="true">{block.ordered ? `${block.index}.` : "•"}</span>
        )}
        <EditableText
          key={`${revision}-${block.rev ?? 0}`}
          runs={block.runs}
          block={block.id}
          rich={rich}
          placeholder={heading ? "Heading" : block.type === "item" ? "List item" : "Type here, or press / to add something"}
          caret={caret}
          label={name[0]!.toUpperCase() + name.slice(1)}
          onChange={(runs) => dispatch({ type: "text", ...on, runs })}
          onBlur={() => dispatch({ type: "pause" })}
          onSplit={block.type === "paragraph" && block.pre ? undefined : (before, after) => dispatch({ type: "split", ...on, before, after })}
          onMerge={(direction) => dispatch({ type: "merge", ...on, direction })}
          onSlash={empty ? () => setInsertAt(place) : undefined}
          className={cn(LINE, "min-w-0 flex-1", block.type === "paragraph" && "max-sm:empty:before:content-['Type_here'] [&:not(:focus)]:empty:before:content-none")}
          style={{ ...css, textAlign: block.type === "item" ? undefined : block.align }}
        />
      </div>
      {empty ? <QuickAdd place={place} dispatch={dispatch} /> : null}
    </BlockFrame>
  );
});

/** A line, or the gap between two pages. */
function MarkBlock(position: BlockPosition & { look: OutputStyle; format: string }) {
  const { block, look, format } = position;
  return (
    <BlockFrame {...position} focusable className={block.type === "break" ? "-mx-4 my-[1.2em] sm:-mx-(--margin)" : "my-[0.8em]"}>
      {block.type === "rule" ? (
        <hr className="my-2 border-0 border-t" style={{ borderColor: look.borderColor }} />
      ) : (
        <div className="grid h-8 place-items-center bg-surface font-sans text-sm text-ink-muted">{format === "pptx" ? "New slide" : "New page"}</div>
      )}
    </BlockFrame>
  );
}

const TableBlock = memo(function TableBlock({ look, revision, caret, ...position }: BlockProps<DraftTable>) {
  const { block, section, name, dispatch } = position;
  const [shown, setShown] = useState(STEP);
  const [cell, setCell] = useState({ row: block.rows[0]?.id ?? 0, column: 0 });
  const header = block.header || (look.firstRowHeader && block.rows.length > 1);
  const line = `1px solid ${look.borderColor}`;
  const unseen = block.totalRows - block.seen;
  return (
    <BlockFrame {...position} cell={cell} className="my-[0.8em]">
      <div className="overflow-x-auto p-0.5">
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <tbody>
            {block.rows.slice(0, shown).map((r, i) => {
              const isHeader = header && i === 0;
              const Cell = isHeader ? "th" : "td";
              const band = look.banded && (i - (header ? 1 : 0)) % 2 === 1;
              return (
                <tr key={r.id}>
                  {r.cells.map((text, c) => (
                    <Cell
                      key={c}
                      onFocus={() => setCell({ row: r.id, column: c })}
                      scope={isHeader ? "col" : undefined}
                      style={{
                        background: isHeader ? look.headerFill : band ? look.bandFill : undefined,
                        color: isHeader ? look.headerText : undefined,
                        fontWeight: isHeader ? 700 : 400,
                        padding: "0.35em 0.6em",
                        verticalAlign: "top",
                        textAlign: "left",
                        minWidth: "5em",
                        ...(look.borders === "all" ? { border: line } : look.borders === "rows" ? { borderBottom: line } : {}),
                      }}
                    >
                      <EditableText
                        key={`${revision}-${block.rev ?? 0}`}
                        caret={i === 0 && c === 0 ? caret : null}
                        runs={[{ text }]}
                        label={`${name[0]!.toUpperCase()}${name.slice(1)}, row ${i + 1}, column ${c + 1}`}
                        onChange={(runs) => dispatch({ type: "cell", section, block: block.id, row: r.id, column: c, text: plainText(runs) })}
                        onBlur={() => dispatch({ type: "pause" })}
                        className={FIELD}
                      />
                    </Cell>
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
    </BlockFrame>
  );
});

/** For the keyboard, where there is no clicking on the page. In an empty part it also says what to do. */
function StartLine({ empty, onStart }: { empty: boolean; onStart: () => void }) {
  return (
    <button
      type="button"
      onClick={onStart}
      className={cn("font-sans text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-deep", empty ? "w-full cursor-text py-1 text-left opacity-60" : "sr-only focus:not-sr-only focus:rounded-md focus:px-2 focus:py-1")}
    >
      {empty ? "Click anywhere and start typing" : "Start a new line at the end"}
    </button>
  );
}

/** The cover and the contents as they will come out. They are changed in the sidebar. */
function FrontMatter({ extras, sections, look }: { extras: Extras; sections: DraftSection[]; look: OutputStyle }) {
  const { cover, contents, logo } = extras;
  const logoUrl = useEditor().assets.get(logo ?? "")?.url;
  const headings = contents
    ? sections.flatMap((s) => [
        ...(s.title ? [{ level: 1, text: s.title }] : []),
        ...s.blocks.flatMap((b) => (b.type === "heading" && plainText(b.runs).trim() ? [{ level: b.level, text: plainText(b.runs) }] : [])),
      ])
    : [];
  const title: CSSProperties = { color: look.headingColor, fontWeight: 700, lineHeight: 1.15, overflowWrap: "anywhere" };
  return (
    <>
      {cover ? (
        <section aria-label="Cover" className={cn(SHEET, "mb-5 flex min-h-[28rem] flex-col justify-center")}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser
            <img src={logoUrl} alt="" className="mb-auto max-h-14 max-w-40 self-start object-contain" />
          ) : null}
          <p style={{ ...title, fontSize: "2.6em" }}>{cover.title}</p>
          <p className="mt-2 text-[1.3em]">{cover.subtitle}</p>
          <p className="mt-6 font-bold">{cover.author}</p>
          <p className="mb-auto">{cover.date}</p>
        </section>
      ) : null}
      {contents ? (
        <section aria-label="Contents" className={cn(SHEET, "mb-5")}>
          <p style={{ ...title, fontSize: `${HEADING_SCALE[0]}em` }}>Contents</p>
          {headings.length ? (
            <ul className="mt-3 space-y-1">
              {headings.slice(0, 200).map((h, i) => (
                <li key={i} style={{ paddingLeft: `${(h.level - 1) * 1.2}em` }}>
                  {h.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 font-sans text-sm">There are no headings yet. Turn a line into a heading and it shows up here.</p>
          )}
        </section>
      ) : null}
    </>
  );
}

/** Pale slanted text, once for each page's height. */
function watermarkImage(text: string, width: number, height: number): string {
  const size = Math.min(width / Math.max(text.length * 0.5, 4), 130);
  const safe = text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="50%" y="50%" text-anchor="middle" font-family="Arial" font-weight="700" font-size="${size}" fill="#808080" fill-opacity="0.2" transform="rotate(-45 ${width / 2} ${height / 2})">${safe}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function SectionEditor({ section, index, format, plain, caret, ...shared }: Omit<Shared, "section"> & { section: DraftSection; index: number; format: string; plain: boolean; caret: Caret | null }) {
  const [shown, setShown] = useState(STEP);
  const { dispatch, look, revision } = shared;
  const unseen = section.totalBlocks - section.seen;
  const more = section.blocks.length > shown || unseen > 0;
  const title = headingLook(format, plain ? null : look, 1);
  const kind = format === "xlsx" ? "Sheet" : format === "pptx" ? "Slide" : "Section";
  return (
    <section data-section={index} data-more={more ? "" : undefined} aria-label={section.title || `${kind} ${index + 1}`} className={format === "pptx" ? cn(SHEET, "mb-5 sm:aspect-video sm:h-auto") : cn(index > 0 && "mt-[2em] border-t border-dashed border-current/30 pt-[1.5em]")}>
      {section.title !== undefined ? (
        <div className={cn(format === "xlsx" && "mb-[0.8em] inline-block max-w-full rounded-md border border-current/30 px-[0.7em] py-[0.2em]")}>
          <EditableText
            key={revision}
            runs={[{ text: section.title }]}
            label={`${kind} ${index + 1} title`}
            onChange={(runs) => dispatch({ type: "title", section: index, text: plainText(runs) })}
            onBlur={() => dispatch({ type: "pause" })}
            className={FIELD}
            style={{ color: look.headingColor, fontFamily: screenFont(title.font), fontWeight: title.bold ? 700 : 400, lineHeight: 1.25, fontSize: format === "xlsx" ? undefined : `${format === "docx" ? title.points / look.fontSize : HEADING_SCALE[0]}em` }}
          />
        </div>
      ) : null}
      {format === "xlsx" ? (
        <SheetGrid blocks={section.blocks.slice(0, shown)} title={section.title} section={index} caret={caret} open={!more} {...shared} />
      ) : (
        section.blocks.slice(0, shown).map((block, i) => {
          const position = { name: blockName(block, i + 1), section: index, isFirst: i === 0, isLast: i === section.blocks.length - 1, ...shared };
          const at = caret?.block === block.id ? caret.at : null;
          if (hasText(block)) return <TextBlock key={block.id} block={block} caret={at} rich={markingFor(format) !== "none"} plain={plain} format={format} {...position} />;
          if (block.type === "table") return <TableBlock key={block.id} block={block} caret={at} {...position} />;
          if (block.type === "image") return <ImageBlock key={block.id} block={block} name={position.name} section={index} isFirst={position.isFirst} isLast={position.isLast} dispatch={shared.dispatch} />;
          return <MarkBlock key={block.id} block={block} format={format} {...position} />;
        })
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 font-sans">
        {section.blocks.length > shown ? (
          <Button variant="secondary" size="sm" onClick={() => setShown((n) => n + STEP)}>
            Show more ({(section.blocks.length - shown).toLocaleString("en-US")} left)
          </Button>
        ) : unseen > 0 ? (
          <p className="text-sm opacity-75">The rest is too long to show here. It’ll be in your file unchanged.</p>
        ) : null}
      </div>
      {more ? null : <StartLine empty={!section.blocks.length && format !== "xlsx"} onStart={() => dispatch({ type: "start", section: index, block: null, side: "below" })} />}
    </section>
  );
}

/** The converted document, in its style, with every piece of text editable in place. */
export default function DocumentEditor({
  sections,
  format,
  style,
  revision,
  caret,
  started,
  extras,
  numbers,
  dispatch,
}: {
  sections: DraftSection[];
  format: string;
  /** Null for plain output. */
  style: OutputStyle | null;
  revision: number;
  caret: Caret | null;
  /** The line begun by a click, while nothing is in it. */
  started: number | null;
  extras: Extras;
  /** Where page numbers go. */
  numbers: (typeof NUMBER_PLACES)[number];
  dispatch: Dispatch<DraftAction>;
}) {
  const [shown, setShown] = useState(20);
  const look = style ?? plainStyle(format);
  const has = (field: keyof OutputStyle) => isStyledFormat(format) && STYLE_FIELDS[format].has(field);
  const textOnly = !isStyledFormat(format);
  const page = pageSize(format, look, !style, extras.landscape);
  const { assets, insertAt, setInsertAt } = useEditor();
  const logoUrl = assets.get(extras.logo ?? "")?.url;
  const [pageWidth, pageHeight] = [PAGE_POINTS[look.pageSize][extras.landscape ? 1 : 0] * PX, PAGE_POINTS[look.pageSize][extras.landscape ? 0 : 1] * PX];
  const css = {
    "--paper": has("background") ? look.background : "#ffffff",
    "--margin": `${page.margin}px`,
    maxWidth: page.width,
    color: look.textColor,
    fontFamily: screenFont(textOnly ? "courier" : look.font),
    fontSize: has("fontSize") ? look.fontSize * PX : 15,
    lineHeight: has("spacing") ? LINE_HEIGHT[look.spacing] : 1.45,
  } as CSSProperties;

  const clicked = useRef<Place | null>(null);
  const pressing = useRef(false);
  /** A click on an empty part of the page starts a line there. A second one starts it where it was clicked, further down. */
  function onClick(e: MouseEvent<HTMLDivElement>) {
    const { clientX: x, clientY: y } = e;
    if (e.detail === 2 && started !== null && clicked.current) {
      // Where empty lines mean nothing, there are none to add.
      const lines = format === "xlsx" || format === "md" || clicked.current.block !== null ? 0 : linesTo(started, y);
      if (lines) dispatch({ type: "start", ...clicked.current, lines });
      return;
    }
    const place = placeFor(e.currentTarget, e.target as HTMLElement, x, y);
    if (!place) return;
    clicked.current = place;
    dispatch({ type: "start", ...place });
  }
  function onFocus(e: FocusEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    /** What goes away moves what is below it, so not while that is being pressed. */
    const settled = (then: () => void) => {
      if (pressing.current) window.addEventListener("pointerup", () => window.setTimeout(then), { once: true });
      else then();
    };
    if (insertAt && target.isContentEditable) settled(() => setInsertAt(null));
    if (started === null) return;
    const own = target.closest<HTMLElement>("[data-frame]")?.dataset.frame ?? target.closest<HTMLElement>("[data-panel]")?.dataset.panel;
    if (Number(own) === started) return;
    settled(() => dispatch({ type: "leave" }));
  }

  const edge = "flex items-center justify-between gap-4 font-sans text-xs opacity-75";
  return (
    <div className="mx-auto" style={css}>
      <FrontMatter extras={extras} sections={sections} look={look} />
      <div
        // Only a shortcut: each part also ends with a button for the keyboard.
        onClick={onClick}
        onFocus={onFocus}
        onPointerDown={() => {
          pressing.current = true;
          window.addEventListener("pointerup", () => (pressing.current = false), { once: true });
          window.addEventListener("pointercancel", () => (pressing.current = false), { once: true });
        }}
        // The actions would cover the line above while someone types, so they come back with the pointer.
        onInput={(e) => (e.currentTarget.dataset.typing = "")}
        onPointerMove={(e) => delete e.currentTarget.dataset.typing}
        className={cn("cursor-text", format !== "pptx" && cn(SHEET, "min-h-[70dvh] pb-32"))}
        style={extras.watermark ? { backgroundImage: watermarkImage(extras.watermark, pageWidth, pageHeight), backgroundRepeat: "repeat-y", backgroundSize: `min(100%, ${pageWidth}px) auto`, backgroundPosition: "top center" } : undefined}
      >
        {extras.header || logoUrl ? (
          <div data-no-type="" className={cn(edge, "-mt-5 mb-6")}>
            <p className="min-w-0 break-words">{extras.header}</p>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser
              <img src={logoUrl} alt="Your logo" className="max-h-9 max-w-32 object-contain" />
            ) : null}
          </div>
        ) : null}
        {sections.slice(0, shown).map((section, i) => (
          <SectionEditor key={i} section={section} index={i} format={format} plain={!style} look={look} revision={revision} caret={caret} dispatch={dispatch} />
        ))}
        {sections.length > shown ? (
          <Button variant="secondary" size="sm" className="mt-4 font-sans" onClick={() => setShown((n) => n + 20)}>
            Show more ({sections.length - shown} left)
          </Button>
        ) : null}
        {extras.footer || numbers !== "none" ? (
          <div data-no-type="" className={cn(edge, "relative mt-8")}>
            <p className={cn("min-w-0 break-words", numbers === "left" && "order-last")}>{extras.footer}</p>
            {numbers !== "none" ? <p className={cn(numbers === "center" && "absolute left-1/2 -translate-x-1/2")}>1 / 3</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
