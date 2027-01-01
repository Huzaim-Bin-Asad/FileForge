import { NextRequest, NextResponse } from "next/server";
import { finishSignup } from "@/lib/auth/pendingSignup";
import { createSession } from "@/lib/auth/session";
import { verifySignupSchema } from "@/lib/auth/validation";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

const FAILURES = {
  wrong_code: { error: "That code isn't right. Check the newest email from us.", status: 400 },
  expired: { error: "That code has expired or was tried too many times. Send a new one.", status: 400 },
  email_taken: { error: "An account with that email already exists. Log in instead.", status: 409 },
} as const;

/** Step 2: the emailed code. This is what creates the account and signs in. */
export async function POST(req: NextRequest) {
  const rate = await checkRateLimit(req, "signup-verify", { limit: 20, windowSeconds: 300 });
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const parsed = verifySignupSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const result = await finishSignup(parsed.data.signupId, parsed.data.code);
  if ("failed" in result) {
    const { error, status } = FAILURES[result.failed];
    return NextResponse.json({ error }, { status });
  }

  await createSession(result.user);
  return NextResponse.json({ user: result.user }, { status: 201 });
}
