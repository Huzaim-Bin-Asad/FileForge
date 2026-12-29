import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { confirmCodes, users } from "@/lib/db/schema";
import { limitAttempts } from "@/lib/auth/attempts";
import { sendConfirmCode } from "@/lib/auth/email";
import { generateNumericCode, hashCode } from "@/lib/auth/otpCode";
import { getSessionUser } from "@/lib/auth/session";

export const runtime = "nodejs";

const CODE_TTL_MS = 15 * 60 * 1000;

/**
 * Emails a code to the account's current address. Accounts without a password
 * need it to set one or to change their email. See lib/auth/confirmIdentity.ts.
 */
export async function POST() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  if (user.passwordHash) {
    return NextResponse.json({ error: "Use your password to confirm it's you." }, { status: 400 });
  }

  const limited = await limitAttempts(user.id, "send_code");
  if (limited) return limited;

  // Only the newest code works.
  await db
    .update(confirmCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(confirmCodes.userId, user.id), isNull(confirmCodes.usedAt)));
  const code = generateNumericCode();
  await db.insert(confirmCodes).values({
    userId: user.id,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });

  try {
    await sendConfirmCode(user.email, code);
  } catch (e) {
    console.error("sendConfirmCode failed", e);
    return NextResponse.json({ error: "Couldn't send the code. Try again." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
