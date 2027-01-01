import type { Block, Run } from "@/lib/converters/document";
import type { BlockEdit, PreviewBlock, PreviewSection, SectionEdit } from "@/lib/converters/edits";

/** The document while it is being edited. `from` is the original's index, or null for something new. */
export interface DraftRow {
  id: number;
  from: number | null;
  cells: string[];
  changed: boolean;
}
type Keyed = { id: number; from: number | null; changed: boolean };
export type DraftTable = Keyed & { type: "table"; header: boolean; rows: DraftRow[]; seen: number; totalRows: number };
export type DraftText = Keyed & Exclude<Block, { type: "table" }>;
export type DraftBlock = DraftTable | DraftText;
export interface DraftSection {
  title?: string;
  blocks: DraftBlock[];
  seen: number;
  totalBlocks: number;
  changed: boolean;
}

export interface DraftState {
  sections: DraftSection[];
  past: DraftSection[][];
  /** Goes up on undo, so the fields on screen are drawn again from the draft. */
  revision: number;
  /** The field last typed in, so one burst of typing is one step to undo. */
  typing: string | null;
  nextId: number;
  /** A paragraph that was just added, which gets the cursor. */
  added: number | null;
}

export type DraftAction =
  | { type: "load"; sections: PreviewSection[] }
  /** Carries on from a draft kept earlier. */
  | { type: "restore"; sections: DraftSection[] }
  | { type: "title"; section: number; text: string }
  | { type: "text"; section: number; block: number; runs: Run[] }
  | { type: "cell"; section: number; block: number; row: number; column: number; text: string }
  | { type: "remove"; section: number; block: number }
  | { type: "addAfter"; section: number; /** Null adds at the start. */ block: number | null }
  | { type: "removeRow"; section: number; block: number; row: number }
  | { type: "addRow"; section: number; block: number; row: number }
  | { type: "pause" }
  | { type: "undo" };

export const EMPTY_DRAFT: DraftState = { sections: [], past: [], revision: 0, typing: null, nextId: 1, added: null };
const MAX_UNDO = 100;

function load(sections: PreviewSection[]): DraftState {
  let id = 1;
  const toDraft = (block: PreviewBlock, from: number): DraftBlock =>
    block.type === "table"
      ? {
          type: "table",
          header: block.header,
          id: id++,
          from,
          changed: false,
          rows: block.rows.map((cells, r) => ({ id: id++, from: r, cells, changed: false })),
          seen: block.rows.length,
          totalRows: block.totalRows ?? block.rows.length,
        }
      : { ...block, id: id++, from, changed: false };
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
  if (action.type === "pause") return state.typing ? { ...state, typing: null } : state;
  if (action.type === "undo") {
    const previous = state.past.at(-1);
    if (!previous) return state;
    return { ...state, sections: previous, past: state.past.slice(0, -1), revision: state.revision + 1, typing: null, added: null };
  }

  /** Saves a step to undo, unless this carries on typing in the same field. */
  const change = (edit: (section: DraftSection) => DraftSection, typing: string | null = null, nextId = state.nextId): DraftState => ({
    ...state,
    sections: state.sections.map((s, i) => (i === action.section ? { ...edit(s), changed: true } : s)),
    past: typing && typing === state.typing ? state.past : [...state.past, state.sections].slice(-MAX_UNDO),
    typing,
    nextId,
    added: action.type === "addAfter" ? state.nextId : null,
  });
  const inBlock = (id: number, edit: (block: DraftBlock) => DraftBlock) => (s: DraftSection) => ({
    ...s,
    blocks: s.blocks.map((b) => (b.id === id ? { ...edit(b), changed: true } : b)),
  });
  const inTable = (id: number, edit: (rows: DraftRow[]) => DraftRow[]) =>
    inBlock(id, (b) => (b.type === "table" ? { ...b, rows: edit(b.rows) } : b));

  switch (action.type) {
    case "title":
      return change((s) => ({ ...s, title: action.text }), `title-${action.section}`);
    case "text":
      return change(inBlock(action.block, (b) => (b.type === "table" ? b : { ...b, runs: action.runs })), `text-${action.block}`);
    case "cell":
      return change(
        inTable(action.block, (rows) =>
          rows.map((r) => (r.id === action.row ? { ...r, changed: true, cells: r.cells.map((c, i) => (i === action.column ? action.text : c)) } : r))
        ),
        `cell-${action.row}-${action.column}`
      );
    case "remove":
      return change((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== action.block) }));
    case "addAfter": {
      const added: DraftBlock = { type: "paragraph", runs: [], id: state.nextId, from: null, changed: true };
      return change(
        (s) => {
          const at = s.blocks.findIndex((b) => b.id === action.block) + 1;
          return { ...s, blocks: [...s.blocks.slice(0, at), added, ...s.blocks.slice(at)] };
        },
        null,
        state.nextId + 1
      );
    }
    case "removeRow":
      return change(inTable(action.block, (rows) => rows.filter((r) => r.id !== action.row)));
    case "addRow":
      return change(
        inTable(action.block, (rows) => {
          const at = rows.findIndex((r) => r.id === action.row) + 1;
          const added = { id: state.nextId, from: null, changed: true, cells: rows[0]!.cells.map(() => "") };
          return [...rows.slice(0, at), added, ...rows.slice(at)];
        }),
        null,
        state.nextId + 1
      );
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
  switch (block.type) {
    case "table":
      return { type: "table", of: block.from!, seen: block.seen, rows: block.rows.map((r) => (r.changed || r.from === null ? r.cells : r.from)) };
    case "heading":
      return { type: "heading", level: block.level, runs: block.runs };
    case "item":
      return { type: "item", ordered: block.ordered, index: block.index, depth: block.depth, runs: block.runs };
    case "paragraph":
      return { type: "paragraph", runs: block.runs, pre: block.pre };
  }
}
