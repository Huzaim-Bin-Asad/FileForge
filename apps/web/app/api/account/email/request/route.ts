import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { emailChangeTokens, users } from "@/lib/db/schema";
import { requestEmailChangeSchema } from "@/lib/auth/validation";
import { confirmEmailedCode, confirmPassword } from "@/lib/auth/confirmIdentity";
import { getSessionUser } from "@/lib/auth/session";
import { generateNumericCode, hashCode } from "@/lib/auth/otpCode";
import { sendEmailChangeCode } from "@/lib/auth/email";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

const CODE_TTL_MS = 15 * 60 * 1000;

/**
 * Step 1 of changing your email: send a code to the *new* address. The
 * `users.email` column is untouched until that code is confirmed — see
 * .../confirm/route.ts. Unlike signup/login, this doesn't need to hide
 * whether an email is taken: the caller is already authenticated, so
 * telling them "that email is in use" leaks nothing they couldn't already
 * infer by trying to sign up with it.
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const rate = await checkRateLimit(req, "email-change-request", { limit: 5, windowSeconds: 600 });
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = requestEmailChangeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { newEmail, password, confirmationCode } = parsed.data;

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  if (newEmail === user.email) {
    return NextResponse.json({ error: "That's already your email." }, { status: 400 });
  }

  // Before the identity check, so a taken address doesn't use up an emailed code.
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, newEmail)).limit(1);
  if (taken) {
    return NextResponse.json({ error: "That email is already in use." }, { status: 400 });
  }

  // A hijacked session alone must not be enough to move an account to an
  // attacker's inbox. Google-only accounts have no password, so they confirm
  // with a code sent to the address they have now.
  const refused = user.passwordHash
    ? await confirmPassword({ id: user.id, passwordHash: user.passwordHash }, password)
    : await confirmEmailedCode(user.id, confirmationCode);
  if (refused) return refused;

  const code = generateNumericCode();
  await db.insert(emailChangeTokens).values({
    userId: user.id,
    newEmail,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });

  try {
    await sendEmailChangeCode(newEmail, code);
  } catch (e) {
    console.error("sendEmailChangeCode failed", e);
    return NextResponse.json(
      { error: "Couldn't send the verification code. Try again." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
