import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { authAttempts } from "@/lib/db/schema";

/**
 * Guess limits that follow the account. lib/rateLimit.ts counts per IP and is
 * off without Upstash, so on its own it can't stop someone who spreads guesses
 * over many addresses. These are in Postgres and always on.
 */
const LIMITS = {
  /** Authenticator and backup codes, at login and when turning 2FA off. */
  two_factor: 10,
  /** The password asked for again inside settings. */
  password: 10,
  /** Codes emailed to the account's current address. */
  confirm_code: 10,
  /** Codes emailed to a new address. */
  email_change: 10,
  /** Emails sent, not guesses. */
  send_code: 5,
} as const;

export type AttemptKind = keyof typeof LIMITS;

const WINDOW = sql`interval '1 hour'`;

/**
 * Counts one attempt and returns a 429 once the hour's allowance is used up.
 * Call it before checking the secret: the count is a single atomic statement,
 * so parallel guesses can't slip past it.
 */
export async function limitAttempts(
  userId: string,
  kind: AttemptKind
): Promise<NextResponse | null> {
  const expired = sql`${authAttempts.windowStartedAt} < now() - ${WINDOW}`;
  const [row] = await db
    .insert(authAttempts)
    .values({ userId, kind, count: 1 })
    .onConflictDoUpdate({
      target: [authAttempts.userId, authAttempts.kind],
      set: {
        count: sql`case when ${expired} then 1 else ${authAttempts.count} + 1 end`,
        windowStartedAt: sql`case when ${expired} then now() else ${authAttempts.windowStartedAt} end`,
      },
    })
    .returning({
      count: authAttempts.count,
      retryAfter: sql<number>`ceil(extract(epoch from ${authAttempts.windowStartedAt} + ${WINDOW} - now()))::int`,
    });

  if (row && row.count <= LIMITS[kind]) return null;
  return NextResponse.json(
    { error: "Too many attempts on this account. Try again in an hour." },
    { status: 429, headers: { "Retry-After": String(Math.max(1, row?.retryAfter ?? 3600)) } }
  );
}

/** Call after a correct answer, so ordinary use never adds up to a lockout. */
export async function clearAttempts(userId: string, kind: AttemptKind): Promise<void> {
  await db
    .delete(authAttempts)
    .where(and(eq(authAttempts.userId, userId), eq(authAttempts.kind, kind)));
}
