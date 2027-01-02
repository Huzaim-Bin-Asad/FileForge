import JSZip from "jszip";
import { attribute, tokenize } from "./markup";

/**
 * Word files often use tables to arrange a page: most CV templates do, with the
 * borders turned off. This turns those back into ordinary text and leaves real
 * tables alone. mammoth doesn't say which tables have borders, so that is read
 * from the file itself.
 */

/** The parts of mammoth's document that matter here. */
export interface DocxElement {
  type: string;
  children?: DocxElement[];
  value?: string;
  styleId?: string | null;
  styleName?: string | null;
  numbering?: unknown;
}

const isLine = (attrs: string) => !/^(nil|none)$/.test(attribute(attrs, "w:val") ?? "none") && !/^f{6}$/i.test(attribute(attrs, "w:color") ?? "");
/** The sides a border can be on. Newer files say start and end for left and right. */
const SIDES: Record<string, string> = {
  "w:top": "top", "w:bottom": "bottom", "w:left": "left", "w:start": "left", "w:right": "right", "w:end": "right", "w:insideh": "across", "w:insidev": "upright",
};
type Borders = Map<string, boolean>;

/** The sides each table style draws, with what it takes from the style it is based on. */
function readStyles(xml: string): Map<string, Borders> {
  const own = new Map<string, Borders>();
  const basedOn = new Map<string, string>();
  let id = "";
  let inBorders = false;
  for (const token of tokenize(xml)) {
    if (token.kind === "text") continue;
    const opening = token.kind === "open";
    if (token.name === "w:style" && opening) own.set((id = attribute(token.attrs, "w:styleid") ?? ""), new Map());
    else if (token.name === "w:tblborders" || token.name === "w:tcborders") inBorders = opening && !token.selfClosing;
    else if (token.kind !== "open") continue;
    else if (token.name === "w:basedon") basedOn.set(id, attribute(token.attrs, "w:val") ?? "");
    else if (inBorders && SIDES[token.name]) {
      const side = SIDES[token.name]!;
      // Parts of a table, such as its first row, can add lines to the whole's.
      own.get(id)?.set(side, isLine(token.attrs) || own.get(id)!.get(side) === true);
    }
  }
  const full = new Map<string, Borders>();
  for (const style of own.keys()) {
    const path = new Set<string>();
    for (let at: string | undefined = style; at && !path.has(at); at = basedOn.get(at)) path.add(at);
    full.set(style, new Map([...path].reverse().flatMap((at) => [...(own.get(at) ?? [])])));
  }
  return full;
}

/** Where the package keeps a part, which isn't always the usual place. */
async function partPath(zip: JSZip, rels: string, kind: string, folder: string): Promise<string | undefined> {
  for (const token of tokenize((await zip.file(rels)?.async("string")) ?? "")) {
    if (token.kind !== "open" || token.name !== "relationship" || !attribute(token.attrs, "type")?.endsWith(`/${kind}`)) continue;
    const target = attribute(token.attrs, "target") ?? "";
    return target.startsWith("/") ? target.slice(1) : folder + target;
  }
  return undefined;
}

/** For each table in the order they start, whether any lines are drawn in it. */
async function findLinedTables(buffer: Buffer): Promise<boolean[]> {
  const zip = await JSZip.loadAsync(buffer);
  const main = (await partPath(zip, "_rels/.rels", "officeDocument", "")) ?? "word/document.xml";
  const folder = main.slice(0, main.lastIndexOf("/") + 1);
  const styles = (await partPath(zip, `${folder}_rels/${main.slice(folder.length)}.rels`, "styles", folder)) ?? `${folder}styles.xml`;
  const byStyle = readStyles((await zip.file(styles)?.async("string")) ?? "");

  const tables: { style: Borders | undefined; own: Borders; cells: boolean }[] = [];
  const open: number[] = [];
  let inBorders = "";
  // mammoth reads the fallback of anything given in two forms.
  for (const token of tokenize((await zip.file(main)?.async("string")) ?? "", new Set(["mc:choice"]))) {
    if (token.kind === "text") continue;
    const opening = token.kind === "open";
    if (token.name === "w:tbl") {
      if (opening) open.push(tables.push({ style: undefined, own: new Map(), cells: false }) - 1);
      else open.pop();
      continue;
    }
    const table = tables[open.at(-1) ?? -1];
    if (!table) continue;
    if (token.name === "w:tblborders" || token.name === "w:tcborders") inBorders = opening && !token.selfClosing ? token.name : "";
    else if (token.kind !== "open") continue;
    else if (token.name === "w:tblstyle") table.style = byStyle.get(attribute(token.attrs, "w:val") ?? "");
    else if (inBorders && SIDES[token.name]) {
      if (inBorders === "w:tblborders") table.own.set(SIDES[token.name]!, isLine(token.attrs));
      else if (isLine(token.attrs)) table.cells = true;
    }
  }
  // What a table says for itself wins over its style, so borders can be turned off.
  return tables.map(({ style, own, cells }) => cells || [...new Map([...(style ?? []), ...own]).values()].some(Boolean));
}

const textOf = (element: DocxElement): string => element.value ?? (element.children ?? []).map(textOf).join("");
const countTables = (element: DocxElement): number => (element.children ?? []).reduce((n, child) => n + countTables(child), element.type === "table" ? 1 : 0);
/** More than a table's cell would hold: a heading, a list, a table or a long passage. */
const isRich = (cell: DocxElement): boolean =>
  (cell.children ?? []).some((c) => c.type === "table" || !!c.numbering || /^(heading \d|title)$/i.test(c.styleName ?? "")) || textOf(cell).length > 400;

function isLayout(rows: DocxElement[], lined: boolean | undefined): boolean {
  const width = Math.max(0, ...rows.map((row) => row.children?.length ?? 0));
  if (rows.length < 2 || width < 2) return true;
  const cells = rows.flatMap((row) => row.children ?? []).filter((cell) => textOf(cell).trim());
  const rich = cells.filter(isRich).length;
  if (lined) return rich > cells.length / 2;
  // Not known, so keep anything that could be a table.
  if (lined === undefined) return rich > 0;
  // With no lines drawn, two columns are labels or dates beside text.
  return rich > 0 || width < 3 || rows.length < 3;
}

/** A row of short cells stays on one line, such as a label and its value. */
function unwrapRow(row: DocxElement): DocxElement[] {
  const cells = (row.children ?? []).filter((cell) => textOf(cell).trim());
  const lines = cells.map((cell) => (cell.children ?? []).filter((c) => textOf(c).trim()));
  const isShort = cells.length > 1 && lines.every((line) => line.length === 1 && line[0]!.type === "paragraph") && !cells.some(isRich) && textOf(row).length < 120;
  if (!isShort) return lines.flat();
  const [first, ...rest] = lines.map((line) => line[0]!);
  const space: DocxElement = { type: "run", children: [{ type: "text", value: " " }] };
  return [{ ...first!, children: [...(first!.children ?? []), ...rest.flatMap((p) => [space, ...(p.children ?? [])])] }];
}

/** Prepares a change to mammoth's document that replaces layout tables with what they hold. */
export async function layoutUnwrapper(buffer: Buffer): Promise<(document: DocxElement) => DocxElement> {
  const lined = await findLinedTables(buffer);
  return (document) => {
    // If the two readings disagree, which table is which is a guess, so only their contents count.
    const known = countTables(document) === lined.length;
    let index = 0;
    const visit = (element: DocxElement): DocxElement[] => {
      const isTable = element.type === "table";
      const hasLines = isTable && known ? lined[index] : undefined;
      if (isTable) index++;
      const children = element.children?.flatMap(visit);
      // Judged as it was, before anything inside it was unwrapped.
      if (isTable && isLayout(element.children ?? [], hasLines)) return children!.flatMap(unwrapRow);
      return [children ? { ...element, children } : element];
    };
    return visit(document)[0]!;
  };
}
