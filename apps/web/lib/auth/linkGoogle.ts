import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  apiKeys,
  backupCodes,
  confirmCodes,
  emailChangeTokens,
  passwordResetTokens,
  refreshTokens,
  users,
} from "@/lib/db/schema";

const DELETED = "The account was deleted while Google was being connected.";

/**
 * Connects a Google account to an existing user with the same email.
 *
 * If the address was confirmed, the same person owns both and nothing else
 * changes. Accounts made before signup asked for a code may have been created
 * by someone else, waiting for the owner to arrive. Google has proven who owns
 * the address, so on those every way in that was set up before now is removed:
 * password, 2FA, sessions, API keys and pending codes.
 *
 * One transaction: a half-finished link would leave the other person a way in.
 */
export async function linkGoogleAccount(
  user: typeof users.$inferSelect,
  google: { sub: string; name?: string }
): Promise<typeof users.$inferSelect> {
  const now = new Date();
  const profile = {
    googleId: google.sub,
    name: user.name ?? google.name ?? null,
    updatedAt: now,
  };

  if (user.emailVerifiedAt) {
    const [linked] = await db.update(users).set(profile).where(eq(users.id, user.id)).returning();
    if (!linked) throw new Error(DELETED);
    return linked;
  }

  const [[linked]] = await db.batch([
    db
      .update(users)
      .set({
        ...profile,
        emailVerifiedAt: now,
        passwordHash: null,
        totpSecretEnc: null,
        totpEnabledAt: null,
      })
      .where(eq(users.id, user.id))
      .returning(),
    db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, user.id), isNull(refreshTokens.revokedAt))),
    db.delete(apiKeys).where(eq(apiKeys.userId, user.id)),
    db.delete(backupCodes).where(eq(backupCodes.userId, user.id)),
    db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt))),
    db
      .update(emailChangeTokens)
      .set({ usedAt: now })
      .where(and(eq(emailChangeTokens.userId, user.id), isNull(emailChangeTokens.usedAt))),
    db
      .update(confirmCodes)
      .set({ usedAt: now })
      .where(and(eq(confirmCodes.userId, user.id), isNull(confirmCodes.usedAt))),
  ]);
  if (!linked) throw new Error(DELETED);
  return linked;
}
