import type { Run } from "@/lib/converters/document";

/** Same as the one in converters/document.ts, which brings the PDF reader along and so can't go to the browser. */
export const plainText = (runs: Run[]) => runs.map((r) => r.text).join("");
