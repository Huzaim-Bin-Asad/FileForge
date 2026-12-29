import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { confirmEmailedCode, confirmPassword } from "@/lib/auth/confirmIdentity";
import { twoFactorSetupSchema } from "@/lib/auth/validation";
import { getSessionUser } from "@/lib/auth/session";
import { buildOtpAuthUri, encryptTotpSecret, formatSecretForDisplay, generateTotpSecret } from "@/lib/auth/totp";

export const runtime = "nodejs";

/**
 * Starts 2FA setup: generates a new secret and stores it (encrypted), but
 * doesn't turn 2FA on yet — that happens in .../enable, once a real code
 * from the app proves it was scanned/entered correctly. Calling this again
 * before enabling just replaces the pending secret, so retrying setup is safe.
 *
 * Takes the password, or an emailed code on accounts without one: otherwise a
 * stolen session could add its own authenticator and lock the owner out. The
 * secret is only ever returned here, so .../enable needs no second check.
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = twoFactorSetupSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  if (user.totpEnabledAt) {
    return NextResponse.json(
      { error: "Two-factor authentication is already on. Turn it off before setting up a new device." },
      { status: 400 }
    );
  }

  const refused = user.passwordHash
    ? await confirmPassword({ id: user.id, passwordHash: user.passwordHash }, parsed.data.password)
    : await confirmEmailedCode(user.id, parsed.data.confirmationCode);
  if (refused) return refused;

  const secret = generateTotpSecret();
  await db
    .update(users)
    .set({ totpSecretEnc: encryptTotpSecret(secret), updatedAt: new Date() })
    .where(eq(users.id, user.id));

  return NextResponse.json({
    secret: formatSecretForDisplay(secret),
    otpauthUri: buildOtpAuthUri(secret, user.email),
  });
}
