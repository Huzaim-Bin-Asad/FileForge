import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { clearAttempts, limitAttempts } from "@/lib/auth/attempts";
import { hashCode } from "@/lib/auth/otpCode";
import { verifyPassword } from "@/lib/auth/password";
import { decryptTotpSecret, verifyTotp } from "@/lib/auth/totp";
import { consumeBackupCode } from "@/lib/auth/backupCodes";
import { db } from "@/lib/db/client";
import { confirmCodes } from "@/lib/db/schema";

/**
 * Proof that the person asking is the account's owner and not just someone
 * holding its session cookie. Each function returns the response to send when
 * the proof fails, or null when it holds.
 */

function refuse(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function confirmPassword(
  user: { id: string; passwordHash: string },
  password: string | undefined,
  wrongMessage = "Password is incorrect."
): Promise<NextResponse | null> {
  if (!password) return refuse("Enter your password to continue.");
  const limited = await limitAttempts(user.id, "password");
  if (limited) return limited;
  if (!(await verifyPassword(password, user.passwordHash))) return refuse(wrongMessage);
  await clearAttempts(user.id, "password");
  return null;
}

/**
 * For accounts with no password. The code goes to the address already on the
 * account (see /api/account/confirm-code). An authenticator code wouldn't do:
 * a stolen session can switch 2FA on with its own authenticator.
 */
export async function confirmEmailedCode(
  userId: string,
  code: string | undefined
): Promise<NextResponse | null> {
  if (!code) return refuse("Enter the code we emailed you.");
  const limited = await limitAttempts(userId, "confirm_code");
  if (limited) return limited;

  const [used] = await db
    .update(confirmCodes)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(confirmCodes.userId, userId),
        eq(confirmCodes.codeHash, hashCode(code.trim())),
        isNull(confirmCodes.usedAt),
        gt(confirmCodes.expiresAt, new Date())
      )
    )
    .returning({ id: confirmCodes.id });
  if (!used) return refuse("That code is invalid or has expired.");
  await clearAttempts(userId, "confirm_code");
  return null;
}

/** An authenticator code or an unused backup code. */
export async function confirmTwoFactor(
  user: { id: string; totpSecretEnc: string },
  code: string,
  wrongStatus = 400
): Promise<NextResponse | null> {
  const limited = await limitAttempts(user.id, "two_factor");
  if (limited) return limited;
  const valid =
    verifyTotp(decryptTotpSecret(user.totpSecretEnc), code) ||
    (await consumeBackupCode(user.id, code));
  if (!valid) return refuse("That code didn't work. Try again.", wrongStatus);
  await clearAttempts(user.id, "two_factor");
  return null;
}
