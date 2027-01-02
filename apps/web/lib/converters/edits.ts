import type { Align, Block, Run, Section } from "./document";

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
  /** Which original block this is a changed version of. Null for a new table. */
  of: number | null;
  /** Each column's original index, or null for a new one. Left out when they are as they were. */
  columns?: (number | null)[];
  /** For a new table, whether its first row is headings. */
  header?: boolean;
  /** An original row by its index, or a new or changed one. */
  rows: (number | string[])[];
  /** How many original rows the browser had. Later ones are kept as they are. */
  seen: number;
}
export interface ImageEdit {
  type: "image";
  /** The id it is sent with. */
  image: string;
  width: number;
  align: Align;
  alt: string;
  caption: string;
}
export type BlockEdit =
  /** An original block by its index. Leaving one out removes it. */
  | number
  | { type: "heading"; level: number; runs: Run[]; align?: Align }
  | { type: "paragraph"; runs: Run[]; pre?: boolean; align?: Align; quote?: boolean }
  | { type: "item"; ordered: boolean; index: number; depth: number; runs: Run[]; checked?: boolean }
  | { type: "rule" }
  | { type: "break" }
  | ImageEdit
  | TableEdit;

/** The id edits use for the converted file itself, when that is a picture. It isn't sent a second time. */
export const SOURCE_IMAGE = "source";

/** About a picture's real size, as a percentage of a page some 640 pixels wide, and never taller than one. */
export const pictureWidth = (width: number, height: number): number =>
  Math.min(100, Math.max(10, Math.floor(Math.min(width / 32, (26 * width) / height)) * 5));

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
        left -= OVERHEAD + ("runs" in block ? block.runs : []).reduce((n, run) => n + run.text.length + OVERHEAD, 0);
        // A picture's bytes would fill the response. The browser has the file.
        shown.push(block.type === "image" ? { ...block, file: { ...block.file, data: new Uint8Array() } } : block);
        continue;
      }
      let rows = 0;
      while (rows < block.rows.length && left > 0) left -= block.rows[rows++]!.reduce((n, cell) => n + cell.length + 4, OVERHEAD);
      shown.push(rows < block.rows.length ? { ...block, rows: block.rows.slice(0, rows), totalRows: block.rows.length } : block);
    }
    return { title, blocks: shown, totalBlocks: blocks.length };
  });
}
