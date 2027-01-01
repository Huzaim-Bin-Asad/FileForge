import { NextRequest, NextResponse } from "next/server";
import { authenticateApiKey, extractApiKey } from "@/lib/apiKeys";
import { conversionDownloadResponse } from "@/lib/conversionDownload";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** The last step of an API conversion: `id` is the `conversion_id` of a completed job. */
export async function GET(req: NextRequest, { params }: Params) {
  const key = extractApiKey(req.headers);
  if (!key) {
    return NextResponse.json(
      { error: "Missing API key. Pass it as 'Authorization: Bearer <key>' or 'x-api-key'." },
      { status: 401 }
    );
  }

  const auth = await authenticateApiKey(key);
  if (!auth) {
    return NextResponse.json({ error: "Invalid or revoked API key." }, { status: 401 });
  }

  const rate = await checkRateLimit(req, "api-download", { limit: 60, windowSeconds: 60 });
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  return conversionDownloadResponse(auth.userId, (await params).id);
}
