import type { Block, Run, Section } from "./document";

/**
 * What the browser shows before a file is made, and what it sends back. Only
 * changed parts travel: the server reads the file again and puts the changes
 * into it, so anything too long to preview still ends up in the result.
 * Types and helpers only, so this is safe to import in the browser.
 */
export type PreviewBlock = Block & {
  /** For a table sent in part, how many rows it really has. */
  totalRows?: number;
};
export interface PreviewSection {
  title?: string;
  blocks: PreviewBlock[];
  totalBlocks: number;
}

export interface TableEdit {
  type: "table";
  /** Which original block this is a changed version of. */
  of: number;
  /** An original row by its index, or a new or changed one. */
  rows: (number | string[])[];
  /** How many original rows the browser had. Later ones are kept as they are. */
  seen: number;
}
export type BlockEdit =
  /** An original block by its index. Leaving one out removes it. */
  | number
  | { type: "heading"; level: number; runs: Run[] }
  | { type: "paragraph"; runs: Run[]; pre?: boolean }
  | { type: "item"; ordered: boolean; index: number; depth: number; runs: Run[] }
  | TableEdit;

/** Sections that aren't listed stay as they are. */
export interface SectionEdit {
  section: number;
  title?: string;
  blocks: BlockEdit[];
  /** How many original blocks the browser had. Later ones are kept as they are. */
  seen: number;
}

/** Characters to send for a preview, which stays well inside the 4.5 MB a response can hold. */
const MAX_PREVIEW = 1_200_000;
/** Rough cost of the JSON around one block or cell. */
const OVERHEAD = 30;

/** As much of the document as fits in a preview, from the start. */
export function toPreview(sections: Section[], budget = MAX_PREVIEW): PreviewSection[] {
  let left = budget;
  return sections.map(({ title, blocks }) => {
    const shown: PreviewBlock[] = [];
    for (const block of blocks) {
      if (left <= 0) break;
      if (block.type !== "table") {
        left -= OVERHEAD + block.runs.reduce((n, run) => n + run.text.length + OVERHEAD, 0);
        shown.push(block);
        continue;
      }
      let rows = 0;
      while (rows < block.rows.length && left > 0) left -= block.rows[rows++]!.reduce((n, cell) => n + cell.length + 4, OVERHEAD);
      shown.push(rows < block.rows.length ? { ...block, rows: block.rows.slice(0, rows), totalRows: block.rows.length } : block);
    }
    return { title, blocks: shown, totalBlocks: blocks.length };
  });
}
