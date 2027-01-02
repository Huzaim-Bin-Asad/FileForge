import type { Align, Block, Run } from "@/lib/converters/document";
import type { BlockEdit, ImageEdit, PreviewBlock, PreviewSection, SectionEdit } from "@/lib/converters/edits";
import type { Insert } from "@/lib/converters/extras";
import { joinRuns, plainText } from "@/lib/runs";

/** The document while it is being edited. `from` is the original's index, or null for something new. */
export interface DraftRow {
  id: number;
  from: number | null;
  cells: string[];
  changed: boolean;
}
type Keyed = {
  id: number;
  from: number | null;
  changed: boolean;
  /** Goes up when the text is changed from outside its field, which then draws it again. */
  rev?: number;
};
type TableContent = {
  type: "table";
  header: boolean;
  rows: DraftRow[];
  seen: number;
  totalRows: number;
  /** Each column's original index, or null for a new one. Left out until columns change. */
  columns?: (number | null)[];
};
type TextContent = Extract<Block, { runs: Run[] }>;
type LineContent = { type: "rule" | "break" };
export type DraftTable = Keyed & TableContent;
export type DraftText = Keyed & TextContent;
export type DraftImage = Keyed & ImageEdit;
export type DraftBlock = DraftTable | DraftText | DraftImage | (Keyed & LineContent);
/** Something to put in, before it has an id. */
export type NewBlock = TextContent | ImageEdit | LineContent | { type: "table"; rows: string[][] };
export interface DraftSection {
  title?: string;
  blocks: DraftBlock[];
  seen: number;
  totalBlocks: number;
  changed: boolean;
}
export const hasText = (block: DraftBlock): block is DraftText => "runs" in block;

/** The kinds of text a block can be turned into. */
export type TextKind = Extract<Insert, "text" | "title" | "heading" | "subheading" | "bullets" | "numbers" | "checklist" | "quote">;

export function kindOf(block: DraftText): TextKind {
  if (block.type === "heading") return block.level === 1 ? "title" : block.level === 2 ? "heading" : "subheading";
  if (block.type === "item") return block.checked !== undefined ? "checklist" : block.ordered ? "numbers" : "bullets";
  return block.quote ? "quote" : "text";
}

export function textOf(kind: TextKind, runs: Run[] = [], align?: Align, depth = 0): TextContent {
  switch (kind) {
    case "title":
    case "heading":
    case "subheading":
      return { type: "heading", level: { title: 1, heading: 2, subheading: 3 }[kind], runs, align };
    case "bullets":
    case "numbers":
      return { type: "item", ordered: kind === "numbers", index: 0, depth, runs };
    case "checklist":
      return { type: "item", ordered: false, index: 0, depth, checked: false, runs };
    case "quote":
      return { type: "paragraph", quote: true, runs, align };
    case "text":
      return { type: "paragraph", runs, align };
  }
}

/** Where the cursor goes next: a block, and a place in its text. */
export interface Caret {
  block: number;
  at: number;
}
type Side = "above" | "below";

export interface DraftState {
  sections: DraftSection[];
  past: DraftSection[][];
  future: DraftSection[][];
  /** Goes up on undo, so the fields on screen are drawn again from the draft. */
  revision: number;
  /** The field last typed in, so one burst of typing is one step to undo. */
  typing: string | null;
  nextId: number;
  caret: Caret | null;
  /** A line begun by clicking an empty part of the page. Left without typing, it goes again. */
  started: { block: number; before: DraftSection[]; after: DraftSection[] } | null;
}

export type DraftAction =
  | { type: "load"; sections: PreviewSection[] }
  /** Carries on from a draft kept earlier. */
  | { type: "restore"; sections: DraftSection[] }
  | { type: "title"; section: number; text: string }
  | { type: "text"; section: number; block: number; runs: Run[] }
  | { type: "cell"; section: number; block: number; row: number; column: number; text: string }
  | { type: "remove"; section: number; block: number }
  /** Without a block to go next to, "above" is the start and "below" the end. */
  | { type: "insert"; section: number; block: number | null; side: Side; blocks: NewBlock[]; /** Takes the place of that block, an empty line. */ replace?: boolean }
  /** A new line to type in, after `lines` empty ones. */
  | { type: "start"; section: number; block: number | null; side: Side; lines?: number }
  /** Left the line that was started. */
  | { type: "leave" }
  | { type: "become"; section: number; block: number; kind: TextKind; /** Where the cursor was, to carry on there. */ at?: number }
  | { type: "align"; section: number; block: number; align: Align }
  | { type: "indent"; section: number; block: number; by: 1 | -1 }
  | { type: "check"; section: number; block: number }
  | { type: "image"; section: number; block: number; change: Partial<Omit<ImageEdit, "type">> }
  /** Enter: what was before the cursor stays, and the rest goes in a new block. */
  | { type: "split"; section: number; block: number; before: Run[]; after: Run[] }
  /** Backspace at the start, or Delete at the end. */
  | { type: "merge"; section: number; block: number; direction: "up" | "down" }
  | { type: "move"; section: number; block: number; /** Or next to another block. */ to: "up" | "down" | { block: number; side: Side } }
  | { type: "duplicate"; section: number; block: number }
  | { type: "removeRow"; section: number; block: number; row: number }
  | { type: "addRow"; section: number; block: number; row: number; side?: Side }
  | { type: "addColumn"; section: number; block: number; column: number; side: Side }
  | { type: "removeColumn"; section: number; block: number; column: number }
  | { type: "pause" }
  | { type: "undo"; caret?: Caret }
  | { type: "redo"; caret?: Caret };

export const EMPTY_DRAFT: DraftState = { sections: [], past: [], future: [], revision: 0, typing: null, nextId: 1, caret: null, started: null };
const MAX_UNDO = 100;
export const MAX_DEPTH = 8;
export const MAX_COLUMNS = 100;

function load(sections: PreviewSection[]): DraftState {
  let id = 1;
  const toDraft = (block: PreviewBlock, from: number): DraftBlock => {
    const key = { id: id++, from, changed: false };
    if (block.type === "image") return { ...key, type: "paragraph", runs: [{ text: block.caption }] }; // No reader gives these yet.
    if (block.type !== "table") return { ...block, ...key };
    const rows = block.rows.map((cells, r) => ({ id: id++, from: r, cells, changed: false }));
    return { ...key, type: "table", header: block.header, rows, seen: rows.length, totalRows: block.totalRows ?? rows.length };
  };
  return {
    ...EMPTY_DRAFT,
    sections: sections.map(({ title, blocks, totalBlocks }) => ({
      title,
      blocks: blocks.map(toDraft),
      seen: blocks.length,
      totalBlocks,
      changed: false,
    })),
    nextId: id,
  };
}

/** Counts numbered lists again, leaving alone those that are just as they came. Zero stands for not counted yet. */
function renumber(blocks: DraftBlock[]): DraftBlock[] {
  const out = [...blocks];
  const count = (places: number[]) => {
    const counted = places.map((p) => (out[p] as { index: number }).index).filter(Boolean);
    const first = counted.length ? Math.min(...counted) : 1;
    places.forEach((p, n) => {
      const item = out[p]!;
      if (item.type === "item" && item.index !== first + n) out[p] = { ...item, index: first + n, changed: true };
    });
  };
  for (let start = 0; start < out.length; start++) {
    if (out[start]!.type !== "item") continue;
    let end = start;
    while (out[end + 1]?.type === "item") end++;
    const list = out.slice(start, end + 1);
    if (list.some((b, i) => b.changed || b.from === null || (i > 0 && b.from !== list[i - 1]!.from! + 1))) {
      // The numbers still being counted at each depth.
      const open: (number[] | undefined)[] = [];
      const closeTo = (depth: number) => {
        for (const places of open.splice(depth)) if (places) count(places);
      };
      for (let p = start; p <= end; p++) {
        const item = out[p]!;
        if (item.type !== "item") continue;
        const numbered = item.ordered && item.checked === undefined;
        closeTo(numbered ? item.depth + 1 : item.depth);
        if (numbered) (open[item.depth] ??= []).push(p);
      }
      closeTo(0);
    }
    start = end;
  }
  return out;
}

/** Without the first of a numbered list, the next one starts it. */
function takeOut(blocks: DraftBlock[], at: number): DraftBlock[] {
  const [gone, next] = [blocks[at]!, blocks[at + 1]];
  const out = blocks.filter((_, i) => i !== at);
  if (gone.type === "item" && gone.ordered && next?.type === "item" && next.ordered && next.depth === gone.depth && blocks[at - 1]?.type !== "item") {
    out[at] = { ...next, index: gone.index, changed: true };
  }
  return out;
}

/** Without the line that was started, if nothing has been done with it. */
function withoutStarted(state: DraftState): DraftState {
  const { started } = state;
  if (!started) return state;
  if (started.after !== state.sections) return { ...state, started: null };
  return { ...state, sections: started.before, past: state.past.slice(0, -1), started: null, caret: null };
}

export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  if (action.type === "load") return load(action.sections);
  if (action.type === "restore") {
    let highest = 0;
    for (const s of action.sections) {
      for (const b of s.blocks) {
        highest = Math.max(highest, b.id);
        if (b.type === "table") for (const r of b.rows) highest = Math.max(highest, r.id);
      }
    }
    return { ...EMPTY_DRAFT, sections: action.sections, nextId: highest + 1 };
  }
  if (action.type === "leave") return withoutStarted(state);
  if (action.type === "start") {
    const base = withoutStarted(state);
    const { section, block, side, lines = 0 } = action;
    const blocks = Array.from({ length: lines + 1 }, () => textOf("text"));
    const next = draftReducer(base, { type: "insert", section, block, side, blocks });
    const id = next.nextId - 1;
    return next === base ? state : { ...next, caret: { block: id, at: 0 }, started: { block: id, before: base.sections, after: next.sections } };
  }
  if (action.type === "pause") return state.typing ? { ...state, typing: null } : state;
  if (action.type === "undo" || action.type === "redo") {
    const undo = action.type === "undo";
    const sections = (undo ? state.past : state.future).at(-1);
    if (!sections) return state;
    return {
      ...state,
      sections,
      past: undo ? state.past.slice(0, -1) : [...state.past, state.sections],
      future: undo ? [...state.future, state.sections] : state.future.slice(0, -1),
      revision: state.revision + 1,
      typing: null,
      caret: action.caret ?? null,
    };
  }

  const section = state.sections[action.section];
  if (!section) return state;
  let nextId = state.nextId;
  /** Saves a step to undo, unless this carries on typing in the same field. */
  const change = (edited: Partial<DraftSection>, { typing = null, caret = null }: { typing?: string | null; caret?: Caret | null } = {}): DraftState => ({
    ...state,
    sections: state.sections.map((s, i) => (i === action.section ? { ...s, ...edited, changed: true } : s)),
    past: typing && typing === state.typing ? state.past : [...state.past, state.sections].slice(-MAX_UNDO),
    future: [],
    typing,
    nextId,
    caret,
  });
  if (action.type === "title") return change({ title: action.text }, { typing: `title-${action.section}` });

  const { blocks } = section;
  const at = blocks.findIndex((b) => b.id === action.block);
  const block = blocks[at];
  const replace = (...next: DraftBlock[]) => [...blocks.slice(0, at), ...next, ...blocks.slice(at + 1)];
  const create = (content: NewBlock): DraftBlock => {
    const key = { id: nextId++, from: null, changed: true };
    if (content.type !== "table") return { ...content, ...key };
    return { ...key, type: "table", header: true, seen: 0, totalRows: 0, rows: content.rows.map((cells) => ({ id: nextId++, from: null, changed: true, cells })) };
  };

  if (action.type === "insert") {
    const added = action.blocks.map(create);
    const place = block ? at + (action.side === "below" ? 1 : 0) : action.side === "below" ? blocks.length : 0;
    const before = blocks.slice(0, place);
    if (action.replace && block && hasText(block) && !plainText(block.runs).trim()) before.pop();
    return change({ blocks: renumber([...before, ...added, ...blocks.slice(place)]) }, { caret: added[0] ? { block: added[0].id, at: 0 } : null });
  }
  if (!block) return state;
  const rev = (block.rev ?? 0) + 1;

  switch (action.type) {
    case "remove":
      return change({ blocks: renumber(takeOut(blocks, at)) });
    case "duplicate": {
      const copy: DraftBlock =
        block.type === "table"
          ? { ...block, id: nextId++, from: null, changed: true, seen: 0, totalRows: 0, columns: undefined, rows: block.rows.map((r) => ({ id: nextId++, from: null, changed: true, cells: r.cells })) }
          : { ...block, id: nextId++, from: null, changed: true };
      return change({ blocks: renumber(replace(block, copy)) }, { caret: { block: copy.id, at: 0 } });
    }
    case "move": {
      const { to } = action;
      const rest = blocks.filter((b) => b !== block);
      const place = to === "up" ? at - 1 : to === "down" ? at + 1 : rest.findIndex((b) => b.id === to.block) + (to.side === "below" ? 1 : 0);
      if (place === at || place < 0 || place > rest.length || (typeof to === "object" && to.block === block.id)) return state;
      // The one that now starts a list takes the number it started with.
      return change({ blocks: renumber([...rest.slice(0, place), block, ...rest.slice(place)]) });
    }
    case "image":
      return block.type === "image" ? change({ blocks: replace({ ...block, ...action.change, changed: true }) }, { typing: `image-${block.id}-${Object.keys(action.change).join()}` }) : state;
  }

  if (block.type === "table") {
    const edit = (rows: DraftRow[], columns = block.columns) => replace({ ...block, rows, columns, changed: true });
    const width = block.rows[0]?.cells.length ?? 0;
    switch (action.type) {
      case "cell":
        return change(
          { blocks: edit(block.rows.map((r) => (r.id === action.row ? { ...r, changed: true, cells: r.cells.map((c, i) => (i === action.column ? action.text : c)) } : r))) },
          { typing: `cell-${action.row}-${action.column}` }
        );
      case "removeRow":
        return change({ blocks: edit(block.rows.filter((r) => r.id !== action.row)) });
      case "addRow": {
        const place = block.rows.findIndex((r) => r.id === action.row) + (action.side === "above" ? 0 : 1);
        const added = { id: nextId++, from: null, changed: true, cells: Array<string>(width).fill("") };
        return change({ blocks: edit([...block.rows.slice(0, place), added, ...block.rows.slice(place)]) });
      }
      case "addColumn":
      case "removeColumn": {
        if (action.type === "addColumn" ? width >= MAX_COLUMNS : width < 2) return state;
        const place = action.column + (action.type === "addColumn" && action.side === "below" ? 1 : 0);
        const splice = <T,>(list: T[], empty: T) => (action.type === "addColumn" ? list.toSpliced(place, 0, empty) : list.toSpliced(place, 1));
        const columns = block.from === null ? undefined : splice(block.columns ?? Array.from({ length: width }, (_, i) => i), null);
        // Each cell's field is told apart by its place, so they all have to be drawn again.
        return change({ blocks: replace({ ...block, rev, changed: true, columns, rows: block.rows.map((r) => ({ ...r, cells: splice(r.cells, "") })) }) });
      }
      default:
        return state;
    }
  }

  if (!hasText(block)) return state;
  const write = (next: Partial<DraftText>) => replace({ ...block, ...next, changed: true } as DraftText);
  const remake = (content: TextContent): DraftBlock => ({ ...content, id: block.id, from: block.from, changed: true, rev });
  const align = block.type === "item" ? undefined : block.align;
  const depth = block.type === "item" ? block.depth : 0;
  switch (action.type) {
    case "text":
      return change({ blocks: write({ runs: action.runs }) }, { typing: `text-${block.id}` });
    case "become":
      return kindOf(block) === action.kind ? state : change({ blocks: renumber(replace(remake(textOf(action.kind, block.runs, align, depth)))) }, { caret: action.at === undefined ? null : { block: block.id, at: action.at } });
    case "align":
      return block.type === "item" ? state : change({ blocks: write({ align: action.align === "left" ? undefined : action.align }) });
    case "indent": {
      const next = Math.min(Math.max(depth + action.by, 0), MAX_DEPTH);
      return block.type !== "item" || next === depth ? state : change({ blocks: renumber(write({ depth: next, index: 0 })) });
    }
    case "check":
      return block.type === "item" ? change({ blocks: write({ checked: !block.checked }) }) : state;
    case "split": {
      const { before, after } = action;
      const kind = kindOf(block);
      // Enter on an empty list item or quote ends it.
      if (!plainText(before).trim() && !plainText(after).trim() && (block.type === "item" || kind === "quote")) {
        const outdented = depth > 0 ? textOf(kind, [], align, depth - 1) : textOf("text");
        return change({ blocks: renumber(replace(remake(outdented))) }, { caret: { block: block.id, at: 0 } });
      }
      const follows = block.type === "heading" && !plainText(after).trim() ? "text" : kind;
      const added = create(textOf(follows, after, align, depth));
      if (added.type === "item" && block.type === "item") added.index = block.index;
      return change({ blocks: renumber(replace({ ...block, runs: before, changed: true, rev }, added)) }, { caret: { block: added.id, at: 0 } });
    }
    case "merge": {
      if (action.direction === "up" && (block.type === "item" || kindOf(block) === "quote")) {
        return change({ blocks: renumber(replace(remake(textOf("text", block.runs, align)))) }, { caret: { block: block.id, at: 0 } });
      }
      const other = blocks[at + (action.direction === "up" ? -1 : 1)];
      if (!other) return state;
      if (!hasText(other)) {
        if (other.type === "rule" || other.type === "break") return change({ blocks: renumber(blocks.filter((b) => b !== other)) }, { caret: { block: block.id, at: action.direction === "up" ? 0 : Infinity } });
        return plainText(block.runs).trim() ? state : change({ blocks: renumber(takeOut(blocks, at)) });
      }
      const [first, second] = action.direction === "up" ? [other, block] : [block, other];
      // An empty line in front just goes, so what follows keeps its look.
      const empty = !plainText(first.runs).trim();
      const kept: DraftBlock = empty
        ? { ...second, rev: (second.rev ?? 0) + 1 }
        : { ...first, runs: joinRuns([...first.runs, ...second.runs]), changed: true, rev: (first.rev ?? 0) + 1 };
      const next = blocks.flatMap((b) => (b === first ? [] : b === second ? [kept] : [b]));
      return change({ blocks: renumber(next) }, { caret: { block: kept.id, at: empty ? 0 : plainText(first.runs).length } });
    }
    default:
      return state;
  }
}

/** Only what changed, in the form the server puts back into the file. */
export function toEdits(sections: DraftSection[]): SectionEdit[] {
  return sections.flatMap((s, section) =>
    s.changed ? [{ section, title: s.title, seen: s.seen, blocks: s.blocks.map(toBlockEdit) }] : []
  );
}

function toBlockEdit(block: DraftBlock): BlockEdit {
  if (!block.changed && block.from !== null) return block.from;
  if (block.type === "table") {
    const rows = block.rows.map((r) => (r.changed || r.from === null ? r.cells : r.from));
    return { type: "table", of: block.from, columns: block.columns, header: block.from === null ? block.header : undefined, rows, seen: block.seen };
  }
  const content: Exclude<DraftBlock, DraftTable> = { ...block };
  for (const key of ["id", "from", "changed", "rev"] as const) delete (content as Partial<Keyed>)[key];
  return content;
}
