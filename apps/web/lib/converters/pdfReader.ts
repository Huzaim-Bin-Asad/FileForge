import { PDFParse } from "pdf-parse";
import { type Block, type Section, pushTable, tidyRuns } from "./document";
import { assertHasText, stripXmlIllegalChars } from "./pdf";
import { joinPages, layoutPages, type PdfPage, type Piece } from "./pdfLayout";

/** The parts of pdf.js used here. pdf-parse loads it but types its way in as private. */
interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<{
    view: number[];
    getTextContent(): Promise<{ items: { str?: string; transform: number[]; width: number; fontName: string; dir: string }[] }>;
    getOperatorList(): Promise<unknown>;
    commonObjs: { has(name: string): boolean; get(name: string): { name?: string } };
    cleanup(): void;
  }>;
}

/** Loading fonts to see which are bold takes time, so very long files go by size alone. */
const MAX_FONT_PAGES = 150;

/** Null when the text runs right to left, which the layout rules here don't follow. */
async function readPages(doc: PdfDocument): Promise<PdfPage[] | null> {
  const pages: PdfPage[] = [];
  let rightToLeft = 0;
  let count = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    if (doc.numPages <= MAX_FONT_PAGES) await page.getOperatorList().catch(() => null);
    const pieces = items.flatMap((item): Piece[] => {
      const text = stripXmlIllegalChars(item.str ?? "");
      if (!text.trim()) return [];
      count++;
      if (item.dir === "rtl") rightToLeft++;
      const font = page.commonObjs.has(item.fontName) ? (page.commonObjs.get(item.fontName)?.name ?? "") : "";
      const [, , c, d, x, y] = item.transform as [number, number, number, number, number, number];
      return [
        {
          text,
          x,
          right: x + item.width,
          y,
          size: Math.hypot(c, d),
          bold: /bold|black|heavy|semibold|demi/i.test(font),
          italic: /italic|oblique/i.test(font),
        },
      ];
    });
    pages.push({ height: page.view[3]! - page.view[1]!, pieces });
    page.cleanup();
  }
  return rightToLeft > count * 0.3 ? null : pages;
}

/** Blank lines separate paragraphs; used when the layout can't be read. */
function toParagraphs(text: string): Block[] {
  return stripXmlIllegalChars(text)
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .flatMap((chunk): Block[] => {
      const runs = tidyRuns([{ text: chunk }]);
      return runs.length ? [{ type: "paragraph", runs }] : [];
    });
}

/**
 * A PDF as sections, divided the way the plain PDF converters divide it: a
 * sheet per table, a slide per page, or one running document.
 */
export async function readPdf(buffer: Buffer, to: string): Promise<Section[]> {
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

    let pages: Block[][] | null = null;
    try {
      const doc = await (parser as unknown as { load(): Promise<PdfDocument> }).load();
      const read = await readPages(doc);
      if (read) pages = layoutPages(read);
    } catch (err) {
      console.error("Reading a PDF's layout failed, using its text alone", err);
    }
    if (!pages?.some((blocks) => blocks.length > 0)) {
      const text = (await parser.getText()).pages;
      assertHasText(text);
      pages = text.map((page) => toParagraphs(page.text));
    }

    if (to === "xlsx") return pages.map((blocks, i) => ({ title: `Page ${i + 1}`, blocks }));
    if (to === "pptx") return pages.map((blocks) => ({ blocks }));
    const blocks = joinPages(pages);
    // Chapters come from the headings, or from the pages when there are none.
    if (to === "epub" && !blocks.some((b) => b.type === "heading")) return pages.map((page, i) => ({ title: `Page ${i + 1}`, blocks: page }));
    return [{ blocks }];
  } finally {
    await parser.destroy();
  }
}
