import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { signupSchema } from "@/lib/auth/validation";
import { hashPassword } from "@/lib/auth/password";
import { sendSignupCode } from "@/lib/auth/email";
import { cancelSignup, startSignup } from "@/lib/auth/pendingSignup";
import { canSendEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

/** Step 1: emails a code. ./verify creates the account once it is typed back in. */
export async function POST(req: NextRequest) {
  const rate = await checkRateLimit(req, "signup", { limit: 5, windowSeconds: 60 });
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { email, password } = parsed.data;

  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    return NextResponse.json(
      { error: "An account with that email already exists." },
      { status: 409 }
    );
  }

  // Without this the code would only reach the server log, and the person would wait for nothing.
  if (!canSendEmail()) {
    return NextResponse.json(
      { error: "Signing up with email isn't available right now. Use Google instead." },
      { status: 503 }
    );
  }

  const passwordHash = await hashPassword(password);
  const signup = await startSignup(email, passwordHash);
  if (!signup) {
    return NextResponse.json(
      { error: "We've sent several codes to this address already. Try again in an hour." },
      { status: 429, headers: { "Retry-After": "3600" } }
    );
  }

  try {
    await sendSignupCode(email, signup.code);
  } catch (e) {
    console.error("sendSignupCode failed", e);
    await cancelSignup(signup.id);
    return NextResponse.json({ error: "Couldn't send the code. Try again." }, { status: 502 });
  }
  return NextResponse.json({ signupId: signup.id });
}
