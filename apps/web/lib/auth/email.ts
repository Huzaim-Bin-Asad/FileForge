import { sendEmail } from "@/lib/email";

/**
 * Sends the password-reset email over SMTP (see lib/email.ts). Without SMTP
 * configured (local dev), the email is logged instead so the flow stays
 * testable without a real mailbox.
 */
export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  await sendEmail({
    to: email,
    subject: "Reset your FileForge password",
    html: `
      <p>Someone asked to reset the password for this FileForge account.</p>
      <p><a href="${resetUrl}">Reset your password</a></p>
      <p>This link expires in 1 hour. If you didn't request this, you can ignore this email.</p>
    `,
    text: `Reset your FileForge password: ${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, you can ignore this email.`,
  });
}

/**
 * Sends the email-change verification code to the *new* address — proving
 * it's reachable is the whole point, so this never goes to the old one.
 * Same log-instead fallback as the password reset email above.
 */
export async function sendEmailChangeCode(newEmail: string, code: string): Promise<void> {
  await sendEmail({
    to: newEmail,
    subject: `${code} is your FileForge verification code`,
    html: `
      <p>Use this code to confirm this as your new FileForge sign-in email:</p>
      <p style="font-size: 28px; font-weight: 700; letter-spacing: 4px;">${code}</p>
      <p>This code expires in 15 minutes. If you didn't request this, you can ignore this email.</p>
    `,
    text: `Your FileForge verification code: ${code}\n\nThis code expires in 15 minutes. If you didn't request this, you can ignore this email.`,
  });
}

/** Sent while signing up. No account exists until the code is entered. */
export async function sendSignupCode(email: string, code: string): Promise<void> {
  await sendEmail({
    to: email,
    subject: `${code} is your FileForge signup code`,
    html: `
      <p>Use this code to finish creating your FileForge account:</p>
      <p style="font-size: 28px; font-weight: 700; letter-spacing: 4px;">${code}</p>
      <p>This code expires in 15 minutes. If you didn't sign up, you can ignore this email and no account will be created.</p>
    `,
    text: `Your FileForge signup code: ${code}\n\nThis code expires in 15 minutes. If you didn't sign up, you can ignore this email and no account will be created.`,
  });
}

/** Sent to the *current* address, to confirm a change to an account that has no password. */
export async function sendConfirmCode(email: string, code: string): Promise<void> {
  await sendEmail({
    to: email,
    subject: `${code} is your FileForge confirmation code`,
    html: `
      <p>Use this code to confirm a change to your FileForge account:</p>
      <p style="font-size: 28px; font-weight: 700; letter-spacing: 4px;">${code}</p>
      <p>This code expires in 15 minutes. If you didn't ask for it, don't share it: someone may be signed in to your account.</p>
    `,
    text: `Your FileForge confirmation code: ${code}\n\nThis code expires in 15 minutes. If you didn't ask for it, don't share it: someone may be signed in to your account.`,
  });
}

/** Tells the *old* address after an email change. Leaves the new one out, since the old mailbox may no longer be private. */
export async function sendEmailChangedNotice(oldEmail: string): Promise<void> {
  await sendEmail({
    to: oldEmail,
    subject: "Your FileForge email was changed",
    html: `
      <p>The sign-in email for your FileForge account was changed, and this address no longer works for it.</p>
      <p>If you didn't do this, someone else has access to your account.</p>
    `,
    text: `The sign-in email for your FileForge account was changed, and this address no longer works for it.\n\nIf you didn't do this, someone else has access to your account.`,
  });
}

/** Explains why the old password stopped working. See lib/auth/linkGoogle.ts. */
export async function sendGoogleLinkedNotice(email: string): Promise<void> {
  await sendEmail({
    to: email,
    subject: "Google sign-in was connected to your FileForge account",
    html: `
      <p>You can now sign in to FileForge with Google. Your files are still there.</p>
      <p>To keep the account safe, we removed its old password, two-factor login and API keys, and signed out every other device. You can set them up again in your account.</p>
    `,
    text: `You can now sign in to FileForge with Google. Your files are still there.\n\nTo keep the account safe, we removed its old password, two-factor login and API keys, and signed out every other device. You can set them up again in your account.`,
  });
}
