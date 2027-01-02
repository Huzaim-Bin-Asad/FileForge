"use client";

import { useState, type Dispatch, type DragEvent, type FocusEventHandler, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Copy,
  FoldHorizontal,
  FoldVertical,
  GripVertical,
  Plus,
  Table2,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { MAX_COLUMNS, hasText, type DraftAction, type DraftBlock, type DraftTable } from "@/components/preview/draft";
import { useEditor } from "@/components/preview/editorContext";
import InsertPanel from "@/components/preview/InsertPanel";
import type { OutputStyle } from "@/lib/converters/style";
import { insertsFor } from "@/lib/converters/extras";
import { cn } from "@/lib/utils";

/** How many more blocks or rows each "Show more" adds. Thousands of fields at once would make typing lag. */
export const STEP = 100;
/** Keeps the cursor clear of the header and the block's actions. Scroll padding on the page would also move it when the header or sidebar gets focus. */
export const CLEAR = "scroll-mt-[calc(var(--editor-top,0px)+3rem)]";
const HINT = " empty:before:pointer-events-none empty:before:opacity-55 empty:before:content-[attr(data-placeholder)]";
export const FIELD = CLEAR + " rounded-sm hover:outline-1 hover:outline-dashed hover:outline-current focus:outline-2 focus:outline-offset-2 focus:outline-ember-deep" + HINT;
/** For lines of a page, which should feel like paper and not like a form. */
export const LINE = CLEAR + " rounded-sm focus:outline-1 focus:outline-offset-4 focus:outline-ember-deep/35" + HINT;

export interface Shared {
  section: number;
  dispatch: Dispatch<DraftAction>;
  look: OutputStyle;
  /** Given to fields so undo can redraw them. */
  revision: number;
}

export function Tool({ label, Icon, onClick, disabled, children }: { label: string; Icon: LucideIcon; onClick: () => void; disabled?: boolean; /** Short text next to the icon. */ children?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-8 items-center justify-center gap-1 rounded-md text-[13px] leading-none font-medium whitespace-nowrap text-ink enabled:hover:bg-hover disabled:opacity-35",
        children ? "px-1.5" : "w-8"
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {children}
    </button>
  );
}

/** What is being dragged, since the browser only tells once it is dropped. */
let dragged: { section: number; block: number } | null = null;

export interface BlockPosition {
  block: DraftBlock;
  section: number;
  /** What it is called, such as "table 3". */
  name: string;
  isFirst: boolean;
  isLast: boolean;
  dispatch: Dispatch<DraftAction>;
}

/** Actions for a block, shown while something in it has focus. */
export function BlockTools({ block, section, name, isFirst, isLast, dispatch, cell, className }: BlockPosition & { /** The cell to add rows and columns next to. */ cell?: { row: number; column: number }; className?: string }) {
  const { setInsertAt } = useEditor();
  const [inTable, setInTable] = useState(false);
  const on = { section, block: block.id };

  function move(to: "up" | "down") {
    const had = document.activeElement;
    dispatch({ type: "move", ...on, to });
    // Moving an element can cost it the focus.
    window.setTimeout(() => {
      if (had instanceof HTMLElement && had.isConnected && document.activeElement !== had) had.focus({ preventScroll: true });
      had?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div
      role="group"
      aria-label={`Actions for ${name}`}
      // Safari doesn't focus a clicked button, so losing the field's focus would hide this before the click lands.
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest("[draggable]")) e.preventDefault();
      }}
      className={cn(
        "pointer-events-none absolute right-0 bottom-full z-10 mb-1 flex w-max gap-0.5 rounded-lg border border-line bg-surface-elevated p-0.5 font-sans opacity-0 shadow-lg transition-opacity group-focus-within/block:pointer-events-auto group-focus-within/block:opacity-100 in-data-typing:opacity-0!",
        className
      )}
    >
      {inTable && block.type === "table" && cell ? (
        <TableTools block={block} name={name} cell={cell} on={on} dispatch={dispatch} onBack={() => setInTable(false)} />
      ) : (
        <>
          <span
            draggable
            // Takes the focus when pressed, or the toolbar would hide and end the drag.
            tabIndex={-1}
            title="Drag to move"
            onDragStart={(e) => {
              dragged = on;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", "");
              const frame = e.currentTarget.closest(".group\\/block");
              if (frame) e.dataTransfer.setDragImage(frame, 0, 0);
            }}
            onDragEnd={() => (dragged = null)}
            className="grid w-6 cursor-grab place-items-center text-ink-muted outline-none active:cursor-grabbing pointer-coarse:hidden"
          >
            <GripVertical className="h-4 w-4" />
          </span>
          <Tool label={`Move ${name} up`} Icon={ArrowUp} disabled={isFirst} onClick={() => move("up")} />
          <Tool label={`Move ${name} down`} Icon={ArrowDown} disabled={isLast} onClick={() => move("down")} />
          <Tool label={`Add above ${name}`} Icon={Plus} onClick={() => setInsertAt({ ...on, side: "above" })}>
            Above
          </Tool>
          <Tool label={`Add below ${name}`} Icon={Plus} onClick={() => setInsertAt({ ...on, side: "below" })}>
            Below
          </Tool>
          {block.type === "table" && cell ? <Tool label={`Rows and columns of ${name}`} Icon={Table2} onClick={() => setInTable(true)} /> : null}
          {/* Rows that were too many to show can't be copied from here. */}
          {block.type === "table" && block.totalRows > block.seen ? null : <Tool label={`Duplicate ${name}`} Icon={Copy} onClick={() => dispatch({ type: "duplicate", ...on })} />}
          <Tool label={`Remove ${name}`} Icon={Trash2} onClick={() => dispatch({ type: "remove", ...on })} />
        </>
      )}
    </div>
  );
}

function TableTools({ block, name, cell, on, dispatch, onBack }: { block: DraftTable; name: string; cell: { row: number; column: number }; on: { section: number; block: number }; dispatch: Dispatch<DraftAction>; onBack: () => void }) {
  const at = Math.max(block.rows.findIndex((r) => r.id === cell.row), 0);
  const row = block.rows[at]?.id ?? 0;
  const width = block.rows[0]?.cells.length ?? 0;
  const column = Math.min(cell.column, width - 1);
  const [r, c] = [at + 1, column + 1];
  return (
    <>
      <Tool label={`Back to actions for ${name}`} Icon={ArrowLeft} onClick={onBack} />
      <Tool label={`Add a row above row ${r}`} Icon={BetweenHorizontalEnd} onClick={() => dispatch({ type: "addRow", ...on, row, side: "above" })} />
      <Tool label={`Add a row below row ${r}`} Icon={BetweenHorizontalStart} onClick={() => dispatch({ type: "addRow", ...on, row, side: "below" })} />
      <Tool label={`Remove row ${r}`} Icon={FoldVertical} disabled={block.rows.length < 2} onClick={() => dispatch({ type: "removeRow", ...on, row })} />
      <span aria-hidden="true" className="mx-0.5 w-px bg-line" />
      <Tool label={`Add a column left of column ${c}`} Icon={BetweenVerticalEnd} disabled={width >= MAX_COLUMNS} onClick={() => dispatch({ type: "addColumn", ...on, column, side: "above" })} />
      <Tool label={`Add a column right of column ${c}`} Icon={BetweenVerticalStart} disabled={width >= MAX_COLUMNS} onClick={() => dispatch({ type: "addColumn", ...on, column, side: "below" })} />
      <Tool label={`Remove column ${c}`} Icon={FoldHorizontal} disabled={width < 2} onClick={() => dispatch({ type: "removeColumn", ...on, column })} />
    </>
  );
}

/** A block with its actions, its place for adding more, and room to drop things next to it. */
export function BlockFrame({ children, focusable, cell, className, onFocus, ...position }: BlockPosition & { children: ReactNode; /** For blocks without text, which can't have the cursor in them. */ focusable?: boolean; cell?: { row: number; column: number }; className?: string; onFocus?: FocusEventHandler<HTMLDivElement> }) {
  const { block, section, name, dispatch } = position;
  const { format, insertAt, setInsertAt, addPictures, caret } = useEditor();
  const [over, setOver] = useState<"above" | "below" | null>(null);
  const openSide = insertAt?.section === section && insertAt.block === block.id ? insertAt.side : null;
  const takesPictures = insertsFor(format).includes("image");
  const panel = openSide ? <InsertPanel key={openSide} place={{ section, block: block.id, side: openSide, replace: insertAt?.replace }} dispatch={dispatch} /> : null;

  function onDragOver(e: DragEvent) {
    const files = takesPictures && e.dataTransfer.types.includes("Files");
    if (!files && dragged?.section !== section) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    setOver(e.clientY < box.top + box.height / 2 ? "above" : "below");
  }
  function onDrop(e: DragEvent) {
    if (!over) return;
    e.preventDefault();
    e.stopPropagation();
    const files = [...e.dataTransfer.files];
    if (files.length) void addPictures(files, { section, block: block.id, side: over });
    else if (dragged) dispatch({ type: "move", section, block: dragged.block, to: { block: block.id, side: over } });
    setOver(null);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      dispatch({ type: "remove", section, block: block.id });
    }
  }

  return (
    <>
      {openSide === "above" ? panel : null}
      <div
        data-frame={block.id}
        className={cn("group/block relative", className)}
        onFocus={onFocus}
        onDragOver={onDragOver}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
        }}
        onDrop={onDrop}
      >
        {over ? <span aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-ember-deep", over === "above" ? "-top-1" : "-bottom-1")} /> : null}
        {/* The toolbar has the same action for the keyboard. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          title="Add below"
          onClick={() => setInsertAt({ section, block: block.id, side: "below" })}
          className="absolute top-0 -left-8 grid h-7 w-7 place-items-center rounded-md border border-line bg-surface-elevated text-ink-muted opacity-0 transition-opacity group-hover/block:opacity-100 hover:text-ink max-sm:hidden pointer-coarse:hidden"
        >
          <Plus className="h-4 w-4" />
        </button>
        {focusable ? (
          <div
            tabIndex={0}
            role="group"
            aria-label={name}
            ref={(node) => {
              if (caret?.block === block.id && node && !node.dataset.focused) {
                node.dataset.focused = "true";
                node.focus({ preventScroll: true });
                node.scrollIntoView({ block: "nearest" });
              }
            }}
            onKeyDown={onKeyDown}
            className={cn(CLEAR, "rounded-sm hover:outline-1 hover:outline-dashed hover:outline-current focus:outline-2 focus:outline-offset-2 focus:outline-ember-deep")}
          >
            {children}
          </div>
        ) : (
          children
        )}
        <BlockTools {...position} cell={cell} />
      </div>
      {openSide === "below" ? panel : null}
    </>
  );
}

/** What a block is called in its actions' names. */
export const blockName = (block: DraftBlock, number: number) =>
  `${hasText(block) ? (block.type === "heading" ? "heading" : block.type === "item" ? "list item" : "paragraph") : { table: "table", image: "picture", rule: "divider", break: "page break" }[block.type as "table"]} ${number}`;
