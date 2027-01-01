import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { backupCodes as backupCodesTable, users } from "@/lib/db/schema";
import { twoFactorDisableSchema } from "@/lib/auth/validation";
import { getSessionUser } from "@/lib/auth/session";
import { confirmTwoFactor } from "@/lib/auth/confirmIdentity";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

/**
 * Turning 2FA off takes a code from it: the authenticator's or a backup code.
 * The password isn't enough, or the second factor would only ever be as strong
 * as the first.
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const rate = await checkRateLimit(req, "2fa-disable", { limit: 10, windowSeconds: 300 });
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = twoFactorDisableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  if (!user.totpEnabledAt || !user.totpSecretEnc) {
    return NextResponse.json({ error: "Two-factor authentication isn't on." }, { status: 400 });
  }

  const refused = await confirmTwoFactor(
    { id: user.id, totpSecretEnc: user.totpSecretEnc },
    parsed.data.code
  );
  if (refused) return refused;

  await db
    .update(users)
    .set({ totpSecretEnc: null, totpEnabledAt: null })
    .where(eq(users.id, user.id));
  await db.delete(backupCodesTable).where(eq(backupCodesTable.userId, user.id));

  return NextResponse.json({ ok: true });
}
