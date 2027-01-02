import { ConversionError } from "./errors";
import { stripXmlIllegalChars } from "./pdf";
import { sameLook } from "../runs";
import type { FontKey } from "./style";

/**
 * What a file says, without its format. Readers (readers.ts) turn a file into
 * this and writers (writers.ts) turn it back into one, so every format can
 * become every other without a converter per direction.
 */
export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  /** Colors are "#rrggbb". */
  color?: string;
  highlight?: string;
  /** When it isn't the one the style sets. */
  font?: FontKey;
  /** Times the size of the text around it. */
  size?: number;
  /** Only ever http(s) or mailto; see safeHref. */
  href?: string;
}

export type Align = "left" | "center" | "right";

/** A checked PNG or JPEG. */
export interface ImageFile {
  data: Uint8Array;
  format: "png" | "jpg";
  /** In pixels. */
  width: number;
  height: number;
}

export type Block =
  | { type: "heading"; level: number; runs: Run[]; align?: Align }
  /** `pre` keeps spacing exactly as written, for code. */
  | { type: "paragraph"; runs: Run[]; pre?: boolean; align?: Align; quote?: boolean }
  /** `checked` is set, true or false, for an entry in a checklist. */
  | { type: "item"; ordered: boolean; index: number; depth: number; runs: Run[]; checked?: boolean }
  /** Rows are all the same length. `header` means the first row is headings. */
  | { type: "table"; rows: string[][]; header: boolean }
  /** `width` is a percentage of the page's. */
  | { type: "image"; file: ImageFile; width: number; align: Align; alt: string; caption: string }
  /** A line across the page. */
  | { type: "rule" }
  /** What follows starts a new page or slide. */
  | { type: "break" };

/** A sheet, slide or chapter. A plain document is a single section. */
export interface Section {
  title?: string;
  blocks: Block[];
}

/** As deep as Word lists go. Without a limit, a hostile file's indents alone could fill memory. */
export const MAX_DEPTH = 8;
const MAX_CELLS = 2_000_000;

/** What a block says, for those that say something. */
export const runsOf = (block: Block): Run[] => ("runs" in block ? block.runs : block.type === "image" && block.caption ? [{ text: block.caption }] : []);

export const plainText = (runs: Run[]) => runs.map((r) => r.text).join("");

/** Links that could run script, or that only work next to the original file, become plain text. */
export function safeHref(href: string | undefined): string | undefined {
  const trimmed = href?.trim();
  return trimmed && /^(https?:\/\/|mailto:)/i.test(trimmed) ? trimmed : undefined;
}

/** Joins runs that look the same and, unless `pre`, tidies the space between them. */
export function tidyRuns(runs: Run[], pre = false): Run[] {
  const out: Run[] = [];
  let atStart = true;
  for (const run of runs) {
    let text = stripXmlIllegalChars(run.text);
    if (!pre) {
      text = text.replace(/[ \t\r\f]+/g, " ").replace(/ ?\n ?/g, "\n");
      if (atStart) text = text.replace(/^[ \n]+/, "");
    }
    if (!text) continue;
    atStart = /[ \n]$/.test(text);
    const last = out.at(-1);
    if (last && sameLook(last, run)) last.text += text;
    else out.push({ ...run, text });
  }
  while (out.length) {
    const last = out.at(-1)!;
    last.text = pre ? last.text.replace(/\n+$/, "") : last.text.trimEnd();
    if (last.text) break;
    out.pop();
  }
  return out;
}

/** Adds a table, or paragraphs when it has one column and so was only ever layout. */
export function pushTable(blocks: Block[], cells: string[][], header = false): void {
  const rows = cells
    .map((row) => row.map((cell) => stripXmlIllegalChars(cell).split("\n").map((l) => l.trim()).filter(Boolean).join("\n")))
    .filter((row) => row.some(Boolean));
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  if (rows.length * width > MAX_CELLS) {
    throw new ConversionError("A table in this file is too large to convert.", 422);
  }
  if (width < 2) {
    for (const [text] of rows) blocks.push({ type: "paragraph", runs: [{ text: text! }] });
    return;
  }
  blocks.push({
    type: "table",
    header,
    rows: rows.map((row) => (row.length === width ? row : [...row, ...Array<string>(width - row.length).fill("")])),
  });
}

/** Pictures-only files would otherwise "convert" to an empty one. */
export function assertHasContent(sections: Section[]): void {
  if (sections.some((s) => s.blocks.length > 0 || s.title)) return;
  throw new ConversionError("This file has no text to convert.", 422);
}
