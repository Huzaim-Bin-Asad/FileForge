import { z } from "zod";
import { type Block, type ImageFile, type Section, MAX_DEPTH, safeHref, tidyRuns } from "./document";
import type { SectionEdit } from "./edits";
import { ConversionError } from "./errors";
import { stripXmlIllegalChars } from "./pdf";
import { FONT_KEYS, type FontKey } from "./style";

const index = z.number().int().min(0);
const flag = z.boolean().optional();
/** Ends up inside CSS and XML, so nothing but six hex digits gets through. */
const color = z.string().regex(/^#[0-9a-f]{6}$/i).optional();
const runs = z.array(
  z.object({ text: z.string(), bold: flag, italic: flag, underline: flag, strike: flag, color, highlight: color, font: z.enum(FONT_KEYS as [FontKey, ...FontKey[]]).optional(), size: z.number().min(0.25).max(10).optional(), href: z.string().optional() })
);
const align = z.enum(["left", "center", "right"]);
const MAX_COLUMNS = 100;

export const editsSchema: z.ZodType<SectionEdit[]> = z.array(
  z.object({
    section: index,
    title: z.string().max(1000).optional(),
    seen: index,
    blocks: z.array(
      z.union([
        index,
        z.discriminatedUnion("type", [
          z.object({ type: z.literal("heading"), level: z.number().int().min(1).max(6), runs, align: align.optional() }),
          z.object({ type: z.literal("paragraph"), runs, pre: flag, align: align.optional(), quote: flag }),
          z.object({ type: z.literal("item"), ordered: z.boolean(), index, depth: index.max(MAX_DEPTH), runs, checked: flag }),
          z.object({ type: z.literal("rule") }),
          z.object({ type: z.literal("break") }),
          z.object({ type: z.literal("image"), image: z.string().max(100), width: z.number().min(5).max(100), align, alt: z.string().max(500), caption: z.string().max(1000) }),
          z.object({ type: z.literal("table"), of: index.nullable(), columns: z.array(index.nullable()).min(1).max(MAX_COLUMNS).optional(), header: flag, rows: z.array(z.union([index, z.array(z.string())])), seen: index }),
        ]),
      ])
    ),
  })
);

const mismatch = () => new ConversionError("Those changes don’t match this file. Open the preview again and redo them.", 400);

/** Looks up originals by index. Each can be used once, so a small request can't ask for a huge file. */
function pickOnce<T>(originals: T[]): (i: number) => T {
  const used = new Set<number>();
  return (i) => {
    if (i >= originals.length || used.has(i)) throw mismatch();
    used.add(i);
    return originals[i]!;
  };
}

/** An empty line, which someone can leave in for the space it takes. */
export const isBlank = (block: Block) => block.type === "paragraph" && !block.runs.length;

/** Puts changes made in the preview into a freshly read document. Empty lines stay, except at the end, and other blocks left empty are dropped. */
export function applyEdits(sections: Section[], edits: SectionEdit[], images: ReadonlyMap<string, ImageFile> = new Map()): Section[] {
  const out = [...sections];
  const sectionAt = pickOnce(sections);
  for (const edit of edits) {
    const original = sectionAt(edit.section);
    const blockAt = pickOnce(original.blocks);
    const blocks = edit.blocks.flatMap((block): Block[] => {
      if (typeof block === "number") return [blockAt(block)];
      if (block.type === "table") {
        if (block.of === null) {
          const added = block.rows.map((row) => (typeof row === "number" ? [] : row.map((cell) => stripXmlIllegalChars(cell).trim())));
          const width = added[0]?.length ?? 0;
          if (added.some((row) => row.length !== width) || width > MAX_COLUMNS) throw mismatch();
          return width && added.some((row) => row.some(Boolean)) ? [{ type: "table", header: !!block.header, rows: added }] : [];
        }
        const original = blockAt(block.of);
        if (original.type !== "table") throw mismatch();
        const { columns } = block;
        if (columns?.some((c) => c !== null && c >= original.rows[0]!.length)) throw mismatch();
        const table = columns ? { ...original, rows: original.rows.map((row) => columns.map((c) => (c === null ? "" : row[c]!))) } : original;
        const width = table.rows[0]!.length;
        const rowAt = pickOnce(table.rows);
        const rows = block.rows.map((row) => {
          if (typeof row === "number") return rowAt(row);
          if (row.length !== width) throw mismatch();
          return row.map((cell) => stripXmlIllegalChars(cell).trim());
        });
        rows.push(...table.rows.slice(Math.max(block.seen, 0)));
        // Without its own first row, what is left has no header.
        const header = table.header && block.rows.length > 0;
        return rows.length ? [{ type: "table", header, rows }] : [];
      }
      if (block.type === "rule" || block.type === "break") return [block];
      if (block.type === "image") {
        const { image, ...rest } = block;
        const file = images.get(image);
        if (!file) throw new ConversionError("One of your pictures didn’t reach us. Remove it, add it again and retry.", 400);
        return [{ ...rest, alt: stripXmlIllegalChars(rest.alt), caption: stripXmlIllegalChars(rest.caption).trim(), file }];
      }
      const tidy = tidyRuns(
        block.runs.map((run) => ({ ...run, href: safeHref(run.href) })),
        block.type === "paragraph" && block.pre
      );
      return tidy.length || (block.type === "paragraph" && !block.pre && !block.quote) ? [{ ...block, runs: tidy }] : [];
    });
    blocks.push(...original.blocks.slice(edit.seen));
    while (blocks.length && isBlank(blocks.at(-1)!)) blocks.pop();
    out[edit.section] = {
      // Only some sections have a title to change, such as sheets, slides and chapters.
      title: original.title === undefined ? undefined : edit.title === undefined ? original.title : stripXmlIllegalChars(edit.title).replace(/\s+/g, " ").trim(),
      blocks,
    };
  }
  return out;
}
