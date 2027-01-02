import type { StyleChoice } from "@/components/templates/useStyleChoice";
import { fetchWithAuth } from "@/lib/auth/fetchWithAuth";
import { parseDispositionFilename } from "@/lib/contentDisposition";

export type ConvertResponse =
  | { ok: true; blob: Blob; filename: string; jobId: string | null; conversionId: string | null }
  | { ok: false; message: string; jobId: string | null };

/** Posts one file to /api/convert. Never throws: a network failure is just another `ok: false`. */
export async function requestConversion({
  file,
  type,
  sessionId,
  collectionId,
  style,
}: {
  file: File;
  type: string;
  sessionId?: string;
  collectionId?: string;
  style?: StyleChoice;
}): Promise<ConvertResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("conversionType", type);
  if (sessionId) formData.append("sessionId", sessionId);
  if (collectionId) formData.append("collectionId", collectionId);
  if (style?.kind === "preset") formData.append("preset", style.key);
  if (style?.kind === "custom") formData.append("style", JSON.stringify(style.style));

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
