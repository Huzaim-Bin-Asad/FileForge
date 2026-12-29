/**
 * `Content-Disposition` for a download, and its inverse.
 *
 * Header values are limited to Latin-1, so a plain `filename="报告.docx"`
 * makes `new Response()` throw and the whole request fail. RFC 6266's
 * `filename*` carries the real name; the plain one is an ASCII fallback.
 */
export function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  const encoded = encodeURIComponent(filename.replace(/[\r\n]/g, " ")).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function parseDispositionFilename(header: string | null): string | null {
  const encoded = header?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Malformed encoding: use the plain name below.
    }
  }
  return header?.match(/filename="([^"]+)"/)?.[1] ?? null;
}
