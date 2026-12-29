import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { deactivateAccountSchema } from "@/lib/auth/validation";
import { confirmPassword } from "@/lib/auth/confirmIdentity";
import { clearSessionCookies, getSessionUser, revokeAllSessions } from "@/lib/auth/session";

export const runtime = "nodejs";

/**
 * Deactivates the account without deleting anything: marks it, signs it out
 * everywhere, and (via lib/apiKeys.ts) stops its API keys working. Signing
 * back in reactivates it — see createSession in lib/auth/session.ts.
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = deactivateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, sessionUser.id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  if (user.passwordHash) {
    const refused = await confirmPassword(
      { id: user.id, passwordHash: user.passwordHash },
      parsed.data.password
    );
    if (refused) return refused;
  } else if (parsed.data.confirmation !== "DEACTIVATE") {
    return NextResponse.json(
      { error: "Type DEACTIVATE to confirm." },
      { status: 400 }
    );
  }

  const now = new Date();
  await db.update(users).set({ deactivatedAt: now, updatedAt: now }).where(eq(users.id, user.id));
  await revokeAllSessions(user.id);
  await clearSessionCookies();

  return NextResponse.json({ ok: true });
}
