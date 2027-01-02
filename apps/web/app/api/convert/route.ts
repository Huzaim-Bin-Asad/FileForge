import { NextRequest, NextResponse } from "next/server";
import { runConversion, ConversionError } from "@/lib/conversions";
import { CUSTOM_STYLE_LOGIN, parseStyleChoice } from "@/lib/templates";
import { getJobIdForError } from "@/lib/jobs";
import { getSessionUser, rotateSession } from "@/lib/auth/session";
import { claimSession, isSessionId } from "@/lib/convertSessions";
import { attachmentDisposition } from "@/lib/contentDisposition";
import { CONVERSION_FAILED_MESSAGE } from "@/lib/apiError";
import { checkRateLimit } from "@/lib/rateLimit";
import { editsSchema } from "@/lib/converters/applyEdits";
import type { SectionEdit } from "@/lib/converters/edits";
import { readExtras, readImages } from "@/lib/converters/readExtras";
import { targetFormat } from "@/lib/converters";
import { MAX_REQUEST_BYTES, MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { error: `That file is too large. FileForge accepts files up to ${MAX_UPLOAD_LABEL}.` },
      { status: 413 }
    );
  }

  // The converter on the public pages needs no account, so guests are limited
  // by IP. An expired access token is renewed here first, or someone who is
  // still signed in would be treated as a guest and lose the saved copy.
  let user = await getSessionUser();
  if (!user && (await rotateSession())) user = await getSessionUser();
  if (!user) {
    const rate = await checkRateLimit(req, "guest-convert", { limit: 20, windowSeconds: 60 });
    if (!rate.success) {
      return NextResponse.json(
        { error: "Too many conversions in a row. Wait a minute and try again." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }
  }

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const conversionType = formData.get("conversionType") as string | null;
  const collectionId = (formData.get("collectionId") as string | null) || null;
  const sessionId = (formData.get("sessionId") as string | null) || null;

  if (!file) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }
  if (!conversionType) {
    return NextResponse.json({ error: "No conversion type selected." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: `That file is too large. FileForge accepts files up to ${MAX_UPLOAD_LABEL}.` },
      { status: 413 }
    );
  }
  if (sessionId !== null && !isSessionId(sessionId)) {
    return NextResponse.json({ error: "Invalid session." }, { status: 400 });
  }

  // Only the signed-in converter sends a session. Without this, an expired
  // access token would quietly turn it into a guest conversion that never
  // reaches history; a 401 lets the client refresh and retry.
  if (sessionId && !user) {
    return NextResponse.json({ error: "Your session expired. Log in again." }, { status: 401 });
  }

  const choice = parseStyleChoice(formData.get("preset"), formData.get("style"), conversionType, file.name);
  if (!choice.ok) return NextResponse.json({ error: choice.error }, { status: 400 });
  // Anyone can use a ready-made style; changing one takes an account.
  if (choice.custom && !user) {
    return NextResponse.json({ error: CUSTOM_STYLE_LOGIN }, { status: 401 });
  }

  let edits: SectionEdit[] | null = null;
  const rawEdits = formData.get("edits");
  if (rawEdits !== null) {
    try {
      edits = editsSchema.parse(JSON.parse(String(rawEdits)));
    } catch {
      return NextResponse.json({ error: "We couldn’t read your changes. Open the preview again and redo them." }, { status: 400 });
    }
  }

  let images, extras;
  try {
    images = await readImages(formData.getAll("images"));
    extras = await readExtras(formData.get("extras"), targetFormat(conversionType, file.name), images, formData.getAll("attachments"));
  } catch (err) {
    if (err instanceof ConversionError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }

  const inputBuffer = Buffer.from(await file.arrayBuffer());

  try {
    if (user && sessionId && !(await claimSession(user.id, sessionId))) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }
    const { buffer, filename, mimeType, conversionId, jobId } = await runConversion({
      userId: user?.id ?? null,
      collectionId,
      sessionId,
      conversionType,
      buffer: inputBuffer,
      filename: file.name,
      inputMimeType: file.type,
      style: choice.style,
      edits,
      images,
      extras,
    });

    const headers: Record<string, string> = {
      "Content-Type": mimeType,
      "Content-Disposition": attachmentDisposition(filename),
    };
    if (conversionId) headers["X-Conversion-Id"] = conversionId;
    if (jobId) headers["X-Job-Id"] = jobId;

    return new Response(new Uint8Array(buffer), { headers });
  } catch (err) {
    const jobId = getJobIdForError(err);
    const errorHeaders: Record<string, string> = jobId ? { "X-Job-Id": jobId } : {};
    if (err instanceof ConversionError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: errorHeaders }
      );
    }
    console.error(err);
    return NextResponse.json(
      { error: CONVERSION_FAILED_MESSAGE },
      { status: 500, headers: errorHeaders }
    );
  }
}
