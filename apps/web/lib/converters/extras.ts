import type { ImageFile } from "./document";

/**
 * Things added around a document instead of in it. Types and lists only, so
 * this is safe to import in the browser.
 */
export const NUMBER_PLACES = ["none", "left", "center", "right"] as const;

export interface Extras {
  cover?: { title: string; subtitle: string; author: string; date: string };
  /** A list of the headings, each a link. */
  contents?: boolean;
  header?: string;
  footer?: string;
  /** An added image's id. */
  logo?: string;
  watermark?: string;
  landscape?: boolean;
  /** Left out, the style decides. */
  pageNumbers?: (typeof NUMBER_PLACES)[number];
  /** PDFs to put after the document, by the ids they are sent with. */
  attachments?: string[];
  /** Needed to open the file. Never stored. */
  password?: string;
}
export type Extra = keyof Extras;

const NONE: ReadonlySet<Extra> = new Set();
const EXTRAS: Record<string, ReadonlySet<Extra>> = {
  pdf: new Set<Extra>(["cover", "contents", "header", "footer", "logo", "watermark", "landscape", "pageNumbers", "attachments", "password"]),
  docx: new Set<Extra>(["cover", "contents", "header", "footer", "logo", "landscape", "pageNumbers"]),
  pptx: new Set<Extra>(["cover", "footer", "logo", "pageNumbers"]),
  html: new Set<Extra>(["cover", "contents"]),
};
export const extrasFor = (format: string) => EXTRAS[format] ?? NONE;

/** What can be put into the document itself. */
export type Insert = "text" | "title" | "heading" | "subheading" | "image" | "table" | "bullets" | "numbers" | "checklist" | "quote" | "rule" | "break" | "signature";
const WRITING: Insert[] = ["text", "title", "heading", "subheading", "bullets", "numbers", "checklist", "quote", "table", "rule"];
const PICTURES: Insert[] = ["image", "signature"];
const INSERTS: Record<string, readonly Insert[]> = {
  pdf: [...WRITING, ...PICTURES, "break"],
  docx: [...WRITING, ...PICTURES, "break"],
  pptx: [...WRITING, ...PICTURES, "break"],
  html: [...WRITING, ...PICTURES],
  epub: [...WRITING, ...PICTURES],
  md: WRITING,
  txt: ["text", "bullets", "numbers", "checklist", "table", "rule"],
  xlsx: ["text", "title", "table"],
};
export const insertsFor = (format: string) => INSERTS[format] ?? [];

/** How selected text can look: everything, only what Markdown has marks for, or nothing. */
export const markingFor = (format: string): "full" | "basic" | "none" =>
  format === "md" ? "basic" : format === "txt" || format === "xlsx" ? "none" : "full";

/** The same, with ids looked up, as the writers take it. */
export type ReadyExtras = Omit<Extras, "logo" | "attachments"> & { logo?: ImageFile; attachments?: Uint8Array[] };
