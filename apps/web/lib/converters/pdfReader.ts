import { PDFParse } from "pdf-parse";
import { type Block, type Section, pushTable, tidyRuns } from "./document";
import { assertHasText, extractPdfText } from "./pdf";

/** Blank lines separate paragraphs; PDFs say nothing about headings. */
function toParagraphs(text: string, joinLines = false): Block[] {
  return text.replace(/\r\n/g, "\n").split(/\n\s*\n/).flatMap((chunk): Block[] => {
    const runs = tidyRuns([{ text: joinLines ? chunk.replace(/\n/g, " ") : chunk }]);
    return runs.length ? [{ type: "paragraph", runs }] : [];
  });
}

/**
 * A PDF as sections, divided the way the plain PDF converters divide it: a
 * sheet per table, a slide or chapter per page, or one running document.
 */
export async function readPdf(buffer: Buffer, to: string): Promise<Section[]> {
  if (to !== "xlsx" && to !== "pptx" && to !== "epub") {
    return [{ blocks: toParagraphs(await extractPdfText(buffer), to === "docx") }];
  }

  const parser = new PDFParse({ data: buffer });
  try {
    if (to === "xlsx") {
      const sections = (await parser.getTable()).pages.flatMap((page) =>
        page.tables.map((table, i): Section => {
          const blocks: Block[] = [];
          pushTable(blocks, table.map((row) => row.map((cell) => cell ?? "")));
          return { title: page.tables.length > 1 ? `Page ${page.num} Table ${i + 1}` : `Page ${page.num}`, blocks };
        })
      ).filter((section) => section.blocks.length > 0);
      if (sections.length) return sections;
    }

    const { pages } = await parser.getText(to === "xlsx" ? { cellSeparator: "\t" } : {});
    assertHasText(pages);
    return pages.map((page) => {
      if (to !== "xlsx") return { title: to === "epub" ? `Page ${page.num}` : undefined, blocks: toParagraphs(page.text) };
      // Lines with tabs in them line up in columns; runs of those are the tables.
      const blocks: Block[] = [];
      let rows: string[][] = [];
      const endTable = () => {
        if (rows.length) pushTable(blocks, rows);
        rows = [];
      };
      for (const line of page.text.split("\n")) {
        if (line.trim().includes("\t")) rows.push(line.trim().split("\t"));
        else {
          endTable();
          blocks.push(...toParagraphs(line));
        }
      }
      endTable();
      return { title: `Page ${page.num}`, blocks };
    });
  } finally {
    await parser.destroy();
  }
}
