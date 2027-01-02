import mammoth from "mammoth";
import { htmlToMarkdown } from "./html";

export async function extractDocxAsMarkdown(buffer: Buffer): Promise<string> {
  const { value: html } = await mammoth.convertToHtml({ buffer });
  return htmlToMarkdown(html);
}
