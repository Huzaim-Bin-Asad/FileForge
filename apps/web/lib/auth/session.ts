import { cookies } from "next/headers";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { refreshTokens, users } from "@/lib/db/schema";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  signAccessToken,
  verifyAccessToken,
} from "./accessToken";
import {
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  generateOpaqueToken,
  hashToken,
} from "./refreshToken";

export interface SessionUser {
  id: string;
  email: string;
}

const baseCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
};

/**
 * Starts a session for someone who just fully authenticated (every sign-in
 * path ends here). That's also what reactivates a deactivated account —
 * signing back in is the documented way to undo deactivation. rotateSession
 * refuses deactivated users before calling this, so a refresh can't.
 */
export async function createSession(user: SessionUser) {
  await db
    .update(users)
    .set({ deactivatedAt: null, updatedAt: new Date() })
    .where(and(eq(users.id, user.id), isNotNull(users.deactivatedAt)));

  const accessToken = await signAccessToken({ sub: user.id, email: user.email });
  const refreshToken = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_MAX_AGE_SECONDS * 1000);

  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(ACCESS_TOKEN_COOKIE, accessToken, {
    ...baseCookieOptions,
    path: "/",
    maxAge: ACCESS_TOKEN_MAX_AGE_SECONDS,
  });
  cookieStore.set(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...baseCookieOptions,
    // Must be "/" — proxy.ts's silent refresh reads this cookie from the
    // incoming request on protected pages like /dashboard, /history, etc.
    // A narrower path (e.g. "/api/auth") is never sent by the browser on
    // those requests, so the cookie would exist but be invisible to the one
    // thing that needs it, silently breaking session persistence 15 minutes
    // after every login (the access token's lifetime). Path isn't a
    // meaningful confidentiality boundary here anyway — httpOnly, Secure in
    // production, and SameSite=Lax are what actually protect this cookie.
    path: "/",
    maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS,
  });
}

/** Validates the current refresh cookie, rotates it, and issues a fresh access token. */
export async function rotateSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) return false;

  const tokenHash = hashToken(refreshToken);
  const [row] = await db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!row) {
    await clearSessionCookies();
    return false;
  }

  const [user] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);
  if (!user || user.deactivatedAt) {
    await clearSessionCookies();
    return false;
  }

  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(eq(refreshTokens.id, row.id));

  await createSession({ id: user.id, email: user.email });
  return true;
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (refreshToken) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.tokenHash, hashToken(refreshToken)), isNull(refreshTokens.revokedAt))
      );
  }
  await clearSessionCookies();
}

export async function revokeAllSessions(userId: string) {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

export async function clearSessionCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_COOKIE);
  cookieStore.delete(REFRESH_TOKEN_COOKIE);
}

/**
 * Whether this browser's session is still live in the database. An access
 * token outlives a revoked session by up to 15 minutes, so check this before
 * handing out anything that lasts longer, such as an API key.
 */
export async function hasLiveSession(userId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) return false;
  const [row] = await db
    .select({ id: refreshTokens.id })
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.userId, userId),
        eq(refreshTokens.tokenHash, hashToken(refreshToken)),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, new Date())
      )
    )
    .limit(1);
  return Boolean(row);
}

/** Cheap check from the access-token cookie only — no DB round trip. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!accessToken) return null;

  const payload = await verifyAccessToken(accessToken);
  if (!payload) return null;

  return { id: payload.sub, email: payload.email };
}
