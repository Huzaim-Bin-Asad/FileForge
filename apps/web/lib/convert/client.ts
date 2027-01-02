import type { StyleChoice } from "@/components/templates/useStyleChoice";
import type { PreviewSection, SectionEdit } from "@/lib/converters/edits";
import type { Extras } from "@/lib/converters/extras";
import { MAX_REQUEST_BYTES } from "@/lib/uploadLimits";
import { fetchWithAuth } from "@/lib/auth/fetchWithAuth";
import { parseDispositionFilename } from "@/lib/contentDisposition";

export type ConvertResponse =
  | { ok: true; blob: Blob; filename: string; jobId: string | null; conversionId: string | null }
  | { ok: false; message: string; jobId: string | null };

export type PreviewResponse = { ok: true; sections: PreviewSection[] } | { ok: false; message: string };

/** Asks what the converted file would hold. Never throws, except when aborted. */
export async function requestPreview(file: File, type: string, signal: AbortSignal): Promise<PreviewResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("conversionType", type);
  try {
    const response = await fetch("/api/convert/preview", { method: "POST", body: formData, signal });
    const data = await response.json().catch(() => null);
    if (response.ok && data?.sections) return { ok: true, sections: data.sections };
    return { ok: false, message: data?.error ?? "We couldn’t make a preview. Try again." };
  } catch (err) {
    signal.throwIfAborted();
    console.error(err);
    return { ok: false, message: "Couldn’t reach FileForge. Check your connection and try again." };
  }
}

/** Posts one file to /api/convert. Never throws: a network failure is just another `ok: false`. */
export async function requestConversion({
  file,
  type,
  sessionId,
  collectionId,
  style,
  edits,
  extras,
  images = [],
  attachments = [],
}: {
  file: File;
  type: string;
  sessionId?: string;
  collectionId?: string;
  style?: StyleChoice;
  /** Changes made in the preview. An empty list converts exactly what was shown. */
  edits?: SectionEdit[];
  extras?: Extras;
  /** Added pictures and PDFs, by the ids the edits and extras use. */
  images?: [string, Blob][];
  attachments?: [string, Blob][];
}): Promise<ConvertResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("conversionType", type);
  if (sessionId) formData.append("sessionId", sessionId);
  if (collectionId) formData.append("collectionId", collectionId);
  if (style?.kind === "preset") formData.append("preset", style.key);
  if (style?.kind === "custom") formData.append("style", JSON.stringify(style.style));

  if (edits) formData.append("edits", JSON.stringify(edits));
  if (extras && Object.keys(extras).length) formData.append("extras", JSON.stringify(extras));
  for (const [id, blob] of images) formData.append("images", blob, id);
  for (const [id, blob] of attachments) formData.append("attachments", blob, id);

  if (edits || extras) {
    // Each part has a few hundred bytes of headers around it.
    let size = 8_000;
    for (const [, value] of formData) size += 300 + (typeof value === "string" ? new Blob([value]).size : value.size);
    if (size > MAX_REQUEST_BYTES) {
      const over = `${Math.ceil(((size - MAX_REQUEST_BYTES) / 1024 / 1024) * 10) / 10} MB`;
      return {
        ok: false,
        jobId: null,
        message:
          images.length || attachments.length
            ? `Your file, pictures and attached PDFs are ${over} over what we can send at once. Remove a picture or an attached PDF.`
            : "That’s more changes than we can send with a file this size. Undo some, or split the file first.",
      };
    }
  }

  try {
    // Only the workspace passes a session; guests must not be sent to /login.
    const send = sessionId ? fetchWithAuth : fetch;
    const response = await send("/api/convert", { method: "POST", body: formData });
    const jobId = response.headers.get("X-Job-Id");
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      return { ok: false, jobId, message: data?.error ?? "The conversion failed. Try again." };
    }
    return {
      ok: true,
      jobId,
      conversionId: response.headers.get("X-Conversion-Id"),
      blob: await response.blob(),
      filename: parseDispositionFilename(response.headers.get("Content-Disposition")) ?? file.name,
    };
  } catch {
    return {
      ok: false,
      jobId: null,
      message: "Couldn’t reach FileForge. Check your connection and try again.",
    };
  }
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Safari reads the blob after click() returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
