import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { ConversionError } from "@/lib/converters/errors";
import { STYLE_SOURCES, styleFromFile, type StyleSource } from "@/lib/converters/styleFromFile";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

export const runtime = "nodejs";

/** Reads a file's look and sends it back. Nothing is stored. */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

  const tooLarge = () =>
    NextResponse.json({ error: `That file is too large. FileForge accepts files up to ${MAX_UPLOAD_LABEL}.` }, { status: 413 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 10_000) return tooLarge();

  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return tooLarge();
  const format = file.name.match(/\.([^.]+)$/)?.[1]?.toLowerCase() as StyleSource;
  if (!STYLE_SOURCES.includes(format)) {
    return NextResponse.json({ error: "Use an Excel, Word or PowerPoint file (.xlsx, .docx or .pptx)." }, { status: 400 });
  }

  try {
    return NextResponse.json({ format, style: await styleFromFile(Buffer.from(await file.arrayBuffer()), format) });
  } catch (err) {
    if (err instanceof ConversionError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Reading a file's style failed", err);
    return NextResponse.json({ error: "We couldn’t read the style of that file." }, { status: 422 });
  }
}
