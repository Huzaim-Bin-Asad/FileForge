"use client";

import { Fragment, memo, useState, type CSSProperties, type ReactNode } from "react";
import { BlockTools, FIELD, STEP, type BlockPosition, type Shared } from "@/components/preview/blockTools";
import { hasText, type Caret, type DraftBlock, type DraftTable, type DraftText } from "@/components/preview/draft";
import { useEditor } from "@/components/preview/editorContext";
import EditableText from "@/components/preview/EditableText";
import InsertPanel from "@/components/preview/InsertPanel";
import Button from "@/components/ui/Button";
import { plainText } from "@/lib/runs";
import { cn } from "@/lib/utils";

/** A sheet's own grid and headings look the same whatever the style. */
const GRID = "1px solid #d9dedb";
const MARK = "bg-[#f1f4f2] font-sans text-xs font-normal text-[#56605a] select-none";

/** Empty rows shown after the last, to click and type in. */
const SPARE_ROWS = 6;

/** A to Z, then AA, AB and on. */
function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

/** Each line of text gets a row of its own in the file. */
const rowsIn = (block: DraftBlock) => (block.type === "table" ? block.rows.length + block.totalRows - block.seen : Math.max(hasText(block) ? plainText(block.runs).split("\n").filter((line) => line.trim()).length : 1, 1));

/** The list of things to add, in a row of its own. */
function InsertRow({ section, block, side, columns, dispatch }: { section: number; block: number; side: "above" | "below"; columns: number; dispatch: Shared["dispatch"] }) {
  const { insertAt } = useEditor();
  if (insertAt?.section !== section || insertAt.block !== block || insertAt.side !== side) return null;
  return (
    <tbody>
      <tr>
        <td colSpan={columns + 1} className="px-2" style={{ border: GRID }}>
          <InsertPanel place={{ section, block, side, replace: insertAt.replace }} dispatch={dispatch} />
        </td>
      </tr>
    </tbody>
  );
}

/** The row's number, which stays in view and holds the actions for its row. */
function RowMark({ row, children }: { row: number; children?: ReactNode }) {
  return (
    <th scope="row" className={cn(MARK, "sticky left-0 z-10 w-11 min-w-11 px-1.5 py-[0.45em] text-center align-top group-focus-within/block:z-20")} style={{ border: GRID }}>
      {row}
      {children}
    </th>
  );
}

const TextRow = memo(function TextRow({
  number,
  row,
  columns,
  look,
  revision,
  caret,
  ...position
}: Shared & BlockPosition & { block: DraftText; number: number; row: number; columns: number; caret: number | null }) {
  const { block, section, dispatch } = position;
  const { setInsertAt } = useEditor();
  const empty = block.type === "paragraph" && !plainText(block.runs);
  const heading = block.type === "heading";
  const mark = block.type === "item" ? (block.ordered ? `${block.index}.` : "•") : null;
  return (
    <tbody className="group/block" data-frame={block.id}>
      <tr>
        <RowMark row={row}>
          <BlockTools {...position} className="right-auto left-0" />
        </RowMark>
        <td colSpan={columns} className="px-[0.6em] py-[0.35em] align-top" style={{ border: GRID }}>
          <div className="flex gap-[0.6em]" style={block.type === "item" ? { paddingLeft: `${block.depth}em` } : undefined}>
            {mark ? <span aria-hidden="true">{mark}</span> : null}
            <EditableText
              key={`${revision}-${block.rev ?? 0}`}
              runs={[{ text: plainText(block.runs) }]}
              block={block.id}
              placeholder={empty ? "Type here, or press / to add a table" : "Type here"}
              onSlash={empty ? () => setInsertAt({ section, block: block.id, side: "below", replace: true }) : undefined}
              caret={caret}
              label={`${heading ? "Heading" : block.type === "item" ? "List item" : "Text"} ${number}, row ${row}`}
              onChange={(runs) => dispatch({ type: "text", section, block: block.id, runs })}
              onBlur={() => dispatch({ type: "pause" })}
              className={cn(FIELD, "min-w-0 flex-1")}
              style={heading ? { color: look.headingColor, fontWeight: 700, fontSize: "1.3em", lineHeight: 1.25 } : undefined}
            />
          </div>
        </td>
      </tr>
    </tbody>
  );
});

const TableRows = memo(function TableRows({
  row: firstRow,
  columns,
  look,
  revision,
  caret,
  ...position
}: Shared & BlockPosition & { block: DraftTable; row: number; columns: number; caret: number | null }) {
  const { block, section, dispatch } = position;
  const [shown, setShown] = useState(STEP);
  const [focused, setFocused] = useState({ row: 0, column: 0 });
  const header = block.header || (look.firstRowHeader && block.rows.length > 1);
  const active = block.rows.some((r) => r.id === focused.row) ? focused.row : (block.rows[0]?.id ?? 0);
  const line = `1px solid ${look.borderColor}`;
  const unseen = block.totalRows - block.seen;
  return (
    <tbody className="group/block" data-frame={block.id}>
      {block.rows.slice(0, shown).map((r, i) => {
        const isHeader = header && i === 0;
        const Cell = isHeader ? "th" : "td";
        const band = look.banded && (i - (header ? 1 : 0)) % 2 === 1;
        const css: CSSProperties = {
          background: isHeader ? look.headerFill : band ? look.bandFill : undefined,
          color: isHeader ? look.headerText : undefined,
          fontWeight: isHeader ? 700 : 400,
          border: look.borders === "all" ? line : GRID,
          ...(look.borders === "rows" && { borderBottom: line }),
        };
        const row = firstRow + i;
        return (
          <tr key={r.id}>
            <RowMark row={row}>
              {r.id === active ? <BlockTools {...position} cell={{ row: active, column: focused.column }} className="right-auto left-0" /> : null}
            </RowMark>
            {r.cells.map((cell, c) => (
              <Cell key={c} onFocus={() => setFocused({ row: r.id, column: c })} scope={isHeader ? "col" : undefined} className="px-[0.6em] py-[0.35em] text-left align-top" style={css}>
                <EditableText
                  key={`${revision}-${block.rev ?? 0}`}
                  caret={i === 0 && c === 0 ? caret : null}
                  runs={[{ text: cell }]}
                  label={`Cell ${columnName(c)}${row}`}
                  onChange={(runs) => dispatch({ type: "cell", section, block: block.id, row: r.id, column: c, text: plainText(runs) })}
                  onBlur={() => dispatch({ type: "pause" })}
                  className={cn(FIELD, "min-w-[1.5em]")}
                  // Short values stay on one line, and long ones share the rest of the width.
                  style={cell.length <= 24 ? { overflowWrap: "normal" } : { minWidth: "12em" }}
                />
              </Cell>
            ))}
            {r.cells.length < columns ? <td colSpan={columns - r.cells.length} style={{ border: GRID }} /> : null}
          </tr>
        );
      })}
      {block.rows.length > shown || unseen > 0 ? (
        <tr>
          <td colSpan={columns + 1} className="px-3 py-2 font-sans text-sm" style={{ border: GRID }}>
            {block.rows.length > shown ? (
              <Button variant="secondary" size="sm" onClick={() => setShown((n) => n + STEP)}>
                Show more rows ({(block.rows.length - shown).toLocaleString("en-US")} left)
              </Button>
            ) : (
              `${unseen.toLocaleString("en-US")} more rows are too many to show here. They’ll be in your file unchanged.`
            )}
          </td>
        </tr>
      ) : null}
    </tbody>
  );
});

/** One sheet as Excel shows it: lettered columns, numbered rows, and every line of text in a row. */
export default function SheetGrid({ blocks, title, section, caret, open, ...shared }: Shared & { /** Nothing is left out below, so more can be typed there. */ open: boolean; blocks: DraftBlock[]; title: string | undefined; caret: Caret | null }) {
  const columns = Math.max(1, ...blocks.map((b) => (b.type === "table" ? (b.rows[0]?.cells.length ?? 1) : 1)));
  // A title too long for the sheet's tab is written out in the first row.
  const rows: number[] = [];
  const end = blocks.reduce((row, block) => (rows.push(row), row + rowsIn(block)), title && title.length > 31 ? 2 : 1);
  return (
    <div className="overflow-x-auto pt-9">
      <table className="w-full" style={{ borderCollapse: "collapse" }}>
        <thead aria-hidden="true">
          <tr>
            <td className={cn(MARK, "sticky left-0 z-10 w-11 min-w-11")} style={{ border: GRID }} />
            {Array.from({ length: columns }, (_, c) => (
              <td key={c} className={cn(MARK, "py-1 text-center")} style={{ border: GRID }}>
                {columnName(c)}
              </td>
            ))}
          </tr>
        </thead>
        {blocks.map((block, i) => {
          const position = { section, name: `${block.type === "table" ? "table" : "row"} ${block.type === "table" ? i + 1 : rows[i]}`, isFirst: i === 0, isLast: i === blocks.length - 1, row: rows[i]!, columns, caret: caret?.block === block.id ? caret.at : null, ...shared };
          const insert = { section, block: block.id, columns, dispatch: shared.dispatch };
          return (
            <Fragment key={block.id}>
              <InsertRow {...insert} side="above" />
              {block.type === "table" ? <TableRows block={block} {...position} /> : hasText(block) ? <TextRow block={block} number={i + 1} {...position} /> : null}
              <InsertRow {...insert} side="below" />
            </Fragment>
          );
        })}
        {open ? (
          <tbody aria-hidden="true">
            {Array.from({ length: SPARE_ROWS }, (_, i) => (
              <tr key={i}>
                <td data-empty="" className={cn(MARK, "sticky left-0 z-10 py-[0.45em] text-center")} style={{ border: GRID }}>
                  {end + i}
                </td>
                {Array.from({ length: columns }, (_, c) => (
                  <td key={c} data-empty="" className="py-[0.35em]" style={{ border: GRID }}>
                    &nbsp;
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ) : null}
      </table>
    </div>
  );
}
