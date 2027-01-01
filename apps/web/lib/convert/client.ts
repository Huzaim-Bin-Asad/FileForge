import type { StyleChoice } from "@/components/templates/useStyleChoice";
import type { PreviewSection, SectionEdit } from "@/lib/converters/edits";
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
}: {
  file: File;
  type: string;
  sessionId?: string;
  collectionId?: string;
  style?: StyleChoice;
  /** Changes made in the preview. An empty list converts exactly what was shown. */
  edits?: SectionEdit[];
}): Promise<ConvertResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("conversionType", type);
  if (sessionId) formData.append("sessionId", sessionId);
  if (collectionId) formData.append("collectionId", collectionId);
  if (style?.kind === "preset") formData.append("preset", style.key);
  if (style?.kind === "custom") formData.append("style", JSON.stringify(style.style));

  if (edits) {
    const json = new Blob([JSON.stringify(edits)]);
    // Leaves room for the form's own headers and the style.
    if (file.size + json.size > MAX_REQUEST_BYTES - 8_000) {
      return { ok: false, jobId: null, message: "That’s more changes than we can send with a file this size. Undo some, or split the file first." };
    }
    formData.append("edits", await json.text());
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
