import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, rotateSession } from "@/lib/auth/session";
import { CONVERSION_FAILED_MESSAGE } from "@/lib/apiError";
import { ConversionError, previewFile } from "@/lib/converters";
import { checkRateLimit } from "@/lib/rateLimit";
import { MAX_REQUEST_BYTES, MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Reads a file and returns what the converted one would hold. Nothing is stored. */
export async function POST(req: NextRequest) {
  const tooLarge = () =>
    NextResponse.json({ error: `That file is too large. FileForge accepts files up to ${MAX_UPLOAD_LABEL}.` }, { status: 413 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) return tooLarge();

  // Guests can preview too, limited by IP like converting is.
  let user = await getSessionUser();
  if (!user && (await rotateSession())) user = await getSessionUser();
  if (!user) {
    const rate = await checkRateLimit(req, "guest-preview", { limit: 20, windowSeconds: 60 });
    if (!rate.success) {
      return NextResponse.json(
        { error: "Too many previews in a row. Wait a minute and try again." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  const type = formData?.get("conversionType");
  if (!(file instanceof File)) return NextResponse.json({ error: "Your file didn’t reach us. Go back, choose it again and retry." }, { status: 400 });
  if (typeof type !== "string") return NextResponse.json({ error: "No conversion type selected." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return tooLarge();

  try {
    const sections = await previewFile(type, Buffer.from(await file.arrayBuffer()), file.name);
    return NextResponse.json({ sections });
  } catch (err) {
    if (err instanceof ConversionError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Previewing a file failed", err);
    return NextResponse.json({ error: CONVERSION_FAILED_MESSAGE }, { status: 500 });
  }
}
