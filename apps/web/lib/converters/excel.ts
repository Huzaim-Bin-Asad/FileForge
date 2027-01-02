import ExcelJS from "exceljs";
import type { RenderLine } from "./types";
import { renderLinesToPdf } from "./pdf";

const CELL_SEPARATOR = "    ";

export async function extractXlsxAsPdfLines(buffer: Buffer): Promise<RenderLine[]> {
  const workbook = new ExcelJS.Workbook();
  // exceljs's bundled types declare a local `Buffer extends ArrayBuffer`
  // that doesn't structurally match Node's real Buffer type.
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const lines: RenderLine[] = [];

  workbook.eachSheet((sheet, index) => {
    lines.push({
      text: sheet.name,
      size: 14,
      bold: true,
      spacingAfter: 10,
      pageBreakBefore: index > 1,
    });

    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell) => {
        cells.push(cell.text.trim());
      });
      lines.push({ text: cells.join(CELL_SEPARATOR) });
    });
  });

  return lines;
}

export async function xlsxToPdfBuffer(buffer: Buffer): Promise<Buffer> {
  const lines = await extractXlsxAsPdfLines(buffer);
  return renderLinesToPdf(lines);
}
