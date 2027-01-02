import { PDFParse } from "pdf-parse";
import { type Block, type Section, pushTable, tidyRuns } from "./document";
import { assertHasText, stripXmlIllegalChars } from "./pdf";
import { joinPages, layoutPages, type PdfPage, type Piece, type Rule } from "./pdfLayout";

/** The parts of pdf.js used here. pdf-parse loads it but types its way in as private. */
interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<{
    view: number[];
    getTextContent(): Promise<{ items: { str?: string; transform: number[]; width: number; fontName: string; dir: string }[] }>;
    getOperatorList(): Promise<Operators>;
    commonObjs: { has(name: string): boolean; get(name: string): { name?: string } };
    cleanup(): void;
  }>;
}

interface Operators {
  fnArray: number[];
  argsArray: unknown[][];
}
type Matrix = [number, number, number, number, number, number];

/** pdf.js's own numbers for the drawing steps that matter here (its `OPS`), which pdf-parse doesn't pass on. */
const OP = { save: 10, restore: 11, transform: 12, formBegin: 74, formEnd: 75, fieldBegin: 80, fieldEnd: 81, path: 91 };
const PAINTS = new Set([20, 21, 22, 23, 24, 25, 26, 27]);
const FILLS_ONLY = new Set([22, 23]);

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** The straight lines, box edges and bullets drawn on a page. */
function readDrawing({ fnArray, argsArray }: Operators): Pick<PdfPage, "rules" | "dots"> {
  const rules: Rule[] = [];
  const dots: PdfPage["dots"] = [];
  const stack: Matrix[] = [];
  let matrix: Matrix = [1, 0, 0, 1, 0, 0];

  function addLine(ax: number, ay: number, bx: number, by: number) {
    const rule = { x1: Math.min(ax, bx), x2: Math.max(ax, bx), y1: Math.min(ay, by), y2: Math.max(ay, by) };
    const [width, height] = [rule.x2 - rule.x1, rule.y2 - rule.y1];
    // Most programs draw a line as a very thin box.
    if (height <= 2 && width > 8) rule.y1 = rule.y2 = (rule.y1 + rule.y2) / 2;
    else if (width <= 2 && height > 4) rule.x1 = rule.x2 = (rule.x1 + rule.x2) / 2;
    else return;
    rules.push(rule);
  }

  let inField = false;
  fnArray.forEach((fn, i) => {
    const args = argsArray[i] ?? [];
    // The boxes of a fillable form aren't a table's.
    if (fn === OP.fieldBegin || fn === OP.fieldEnd) inField = fn === OP.fieldBegin;
    if (inField) return;
    if (fn === OP.save) stack.push(matrix);
    else if (fn === OP.restore || fn === OP.formEnd) matrix = stack.pop() ?? matrix;
    else if (fn === OP.transform) matrix = multiply(matrix, args as unknown as Matrix);
    else if (fn === OP.formBegin) {
      stack.push(matrix);
      if (args[0]) matrix = multiply(matrix, args[0] as Matrix);
    } else if (fn === OP.path && PAINTS.has(args[0] as number)) {
      const path = (args[1] as (ArrayLike<number> | null)[] | undefined)?.[0];
      if (!path || typeof path.length !== "number") return;
      const shapes: [number, number][][] = [];
      // Each step is its kind (0 move, 1 line, 2 curve, 3 close) and then its points.
      for (let at = 0; at < path.length; ) {
        const kind = path[at++]!;
        if (kind === 3) {
          const shape = shapes.at(-1);
          if (shape?.[0]) shape.push(shape[0]);
          continue;
        }
        const size = kind === 2 ? 6 : 2;
        const [x, y] = [path[at + size - 2]!, path[at + size - 1]!];
        at += size;
        const point: [number, number] = [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
        if (kind === 0) shapes.push([point]);
        else shapes.at(-1)?.push(point);
      }
      for (const shape of shapes) {
        const xs = shape.map((p) => p[0]);
        const ys = shape.map((p) => p[1]);
        const [x1, x2, y1, y2] = [Math.min(...xs.slice(0, 50)), Math.max(...xs.slice(0, 50)), Math.min(...ys.slice(0, 50)), Math.max(...ys.slice(0, 50))];
        const [width, height] = [x2 - x1, y2 - y1];
        if (width > 1.5 && width < 7 && Math.abs(width - height) < 1) dots.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 });
        else if (width <= 2 || height <= 2) addLine(x1, y1, x2, y2);
        else if (shape.length <= 6 || !FILLS_ONLY.has(args[0] as number)) {
          for (let p = 1; p < shape.length; p++) addLine(...shape[p - 1]!, ...shape[p]!);
        }
      }
    }
  });
  return { rules, dots };
}

/** Loading fonts and drawings to see what is bold or boxed takes time, so very long files go by their text alone. */
const MAX_DRAWN_PAGES = 150;

/** Null when the text runs right to left, which the layout rules here don't follow. */
async function readPages(doc: PdfDocument): Promise<PdfPage[] | null> {
  const pages: PdfPage[] = [];
  let rightToLeft = 0;
  let count = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const drawn = doc.numPages <= MAX_DRAWN_PAGES ? await page.getOperatorList().catch(() => null) : null;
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
    pages.push({ height: page.view[3]! - page.view[1]!, pieces, ...(drawn ? readDrawing(drawn) : { rules: [], dots: [] }) });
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

/** pdf-parse's own reading, for files whose layout isn't read here. It finds boxed tables and nothing else. */
async function readBoxedTables(parser: PDFParse): Promise<Section[]> {
  return (await parser.getTable()).pages.flatMap((page) =>
    page.tables.map((table, i): Section => {
      const blocks: Block[] = [];
      pushTable(blocks, table.map((row) => row.map((cell) => cell ?? "")));
      return { title: page.tables.length > 1 ? `Page ${page.num} Table ${i + 1}` : `Page ${page.num}`, blocks };
    })
  ).filter((section) => section.blocks.length > 0);
}

/**
 * A PDF as sections: a sheet or a slide for each page, or one running document.
 */
export async function readPdf(buffer: Buffer, to: string): Promise<Section[]> {
  const parser = new PDFParse({ data: buffer });
  try {
    let pages: Block[][] | null = null;
    let sawLines = false;
    try {
      const doc = await (parser as unknown as { load(): Promise<PdfDocument> }).load();
      const read = await readPages(doc);
      sawLines = read !== null && doc.numPages <= MAX_DRAWN_PAGES;
      if (read) pages = layoutPages(read);
    } catch (err) {
      console.error("Reading a PDF's layout failed, using its text alone", err);
    }
    if (to === "xlsx" && !sawLines) {
      const sheets = await readBoxedTables(parser);
      if (sheets.length) return sheets;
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
