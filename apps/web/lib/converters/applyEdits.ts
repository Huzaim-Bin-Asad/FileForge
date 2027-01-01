import { z } from "zod";
import { type Block, type Section, MAX_DEPTH, safeHref, tidyRuns } from "./document";
import type { SectionEdit } from "./edits";
import { ConversionError } from "./errors";
import { stripXmlIllegalChars } from "./pdf";

const index = z.number().int().min(0);
const runs = z.array(z.object({ text: z.string(), bold: z.boolean().optional(), italic: z.boolean().optional(), href: z.string().optional() }));

export const editsSchema: z.ZodType<SectionEdit[]> = z.array(
  z.object({
    section: index,
    title: z.string().max(1000).optional(),
    seen: index,
    blocks: z.array(
      z.union([
        index,
        z.discriminatedUnion("type", [
          z.object({ type: z.literal("heading"), level: z.number().int().min(1).max(6), runs }),
          z.object({ type: z.literal("paragraph"), runs, pre: z.boolean().optional() }),
          z.object({ type: z.literal("item"), ordered: z.boolean(), index, depth: index.max(MAX_DEPTH), runs }),
          z.object({ type: z.literal("table"), of: index, rows: z.array(z.union([index, z.array(z.string())])), seen: index }),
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

/** Puts changes made in the preview into a freshly read document. Blocks left empty are dropped. */
export function applyEdits(sections: Section[], edits: SectionEdit[]): Section[] {
  const out = [...sections];
  const sectionAt = pickOnce(sections);
  for (const edit of edits) {
    const original = sectionAt(edit.section);
    const blockAt = pickOnce(original.blocks);
    const blocks = edit.blocks.flatMap((block): Block[] => {
      if (typeof block === "number") return [blockAt(block)];
      if (block.type === "table") {
        const table = blockAt(block.of);
        if (table.type !== "table") throw mismatch();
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
      const tidy = tidyRuns(
        block.runs.map((run) => ({ ...run, href: safeHref(run.href) })),
        block.type === "paragraph" && block.pre
      );
      return tidy.length ? [{ ...block, runs: tidy }] : [];
    });
    out[edit.section] = {
      // Only some sections have a title to change, such as sheets, slides and chapters.
      title: original.title === undefined ? undefined : edit.title === undefined ? original.title : stripXmlIllegalChars(edit.title).replace(/\s+/g, " ").trim(),
      blocks: [...blocks, ...original.blocks.slice(edit.seen)],
    };
  }
  return out;
}
