import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { changePasswordSchema, setPasswordSchema } from "@/lib/auth/validation";
import { confirmEmailedCode, confirmPassword } from "@/lib/auth/confirmIdentity";
import { hashPassword } from "@/lib/auth/password";
import { clearSessionCookies, getSessionUser, revokeAllSessions } from "@/lib/auth/session";

export const runtime = "nodejs";

/**
 * Sets a first password for an account that signs in with Google only. A new
 * password is a lasting way in, so it takes a code sent to the account's email.
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = setPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  if (user.passwordHash) {
    return NextResponse.json(
      { error: "This account already has a password. Use change password instead." },
      { status: 400 }
    );
  }

  const refused = await confirmEmailedCode(user.id, parsed.data.confirmationCode);
  if (refused) return refused;

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db
    .update(users)
    .set({ passwordHash, updatedAt: new Date() })
    .where(eq(users.id, user.id));

  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { currentPassword, newPassword } = parsed.data;

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  if (!user.passwordHash) {
    return NextResponse.json(
      { error: "This account uses Google sign-in and has no password to change." },
      { status: 400 }
    );
  }

  const refused = await confirmPassword(
    { id: user.id, passwordHash: user.passwordHash },
    currentPassword,
    "Current password is incorrect."
  );
  if (refused) return refused;

  const passwordHash = await hashPassword(newPassword);
  await db
    .update(users)
    .set({ passwordHash, updatedAt: new Date() })
    .where(eq(users.id, user.id));

  // Force re-login everywhere rather than trying to keep the current session alive.
  await revokeAllSessions(user.id);
  await clearSessionCookies();

  return NextResponse.json({ ok: true });
}
