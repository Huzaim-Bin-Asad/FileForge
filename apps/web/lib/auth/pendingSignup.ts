import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { pendingSignups, users } from "@/lib/db/schema";
import { generateNumericCode, hashCode } from "@/lib/auth/otpCode";

/**
 * Signups waiting for their emailed code. No user exists until the code is
 * typed back in, so nobody can hold an account under someone else's address.
 *
 * Each signup has its own id, known only to the browser that started it, and
 * its code works only with that id. If two people sign up with one address,
 * the owner's code can't confirm the other person's password.
 */

const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_GUESSES = 5;
/** Emails to one address, whoever asks for them. */
const MAX_CODES_PER_HOUR = 5;

/** Returns null when the address has had its codes for this hour. */
export async function startSignup(
  email: string,
  passwordHash: string
): Promise<{ id: string; code: string } | null> {
  const code = generateNumericCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
  const hourAgo = sql`now() - interval '1 hour'`;

  const [, , inserted] = await db.batch([
    // One at a time per address, so parallel requests can't pass the count together.
    db.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`),
    db.delete(pendingSignups).where(lt(pendingSignups.createdAt, hourAgo)),
    db.execute<{ id: string }>(sql`
      insert into ${pendingSignups} (email, password_hash, code_hash, expires_at)
      select ${email}, ${passwordHash}, ${hashCode(code)}, ${expiresAt}::timestamptz
      where (
        select count(*) from ${pendingSignups}
        where ${pendingSignups.email} = ${email} and ${pendingSignups.createdAt} > ${hourAgo}
      ) < ${MAX_CODES_PER_HOUR}
      returning id
    `),
  ]);
  const id = inserted.rows[0]?.id;
  return id ? { id, code } : null;
}

/** For a code that couldn't be emailed: it shouldn't use up the hour's allowance. */
export async function cancelSignup(id: string): Promise<void> {
  await db.delete(pendingSignups).where(eq(pendingSignups.id, id));
}

type FinishResult =
  | { user: { id: string; email: string } }
  | { failed: "wrong_code" | "expired" | "email_taken" };

/** Creates the account if the code is right. */
export async function finishSignup(id: string, code: string): Promise<FinishResult> {
  // Counted before the code is checked, in one statement, so parallel guesses
  // can't slip past the limit.
  const [pending] = await db
    .update(pendingSignups)
    .set({ guesses: sql`${pendingSignups.guesses} + 1` })
    .where(
      and(
        eq(pendingSignups.id, id),
        lt(pendingSignups.guesses, MAX_GUESSES),
        gt(pendingSignups.expiresAt, new Date())
      )
    )
    .returning();
  if (!pending) return { failed: "expired" };
  if (pending.codeHash !== hashCode(code)) return { failed: "wrong_code" };

  const [[user]] = await db.batch([
    db
      .insert(users)
      .values({
        email: pending.email,
        passwordHash: pending.passwordHash,
        emailVerifiedAt: new Date(),
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email }),
    db.delete(pendingSignups).where(eq(pendingSignups.email, pending.email)),
  ]);
  return user ? { user } : { failed: "email_taken" };
}
