import { after, NextRequest, NextResponse } from "next/server";
import { isInternalPath } from "@/lib/internalPath";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import {
  GOOGLE_OAUTH_NEXT_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
  exchangeGoogleCode,
  getGoogleClientConfig,
} from "@/lib/auth/google";
import { sendGoogleLinkedNotice } from "@/lib/auth/email";
import { linkGoogleAccount } from "@/lib/auth/linkGoogle";
import { createSession } from "@/lib/auth/session";
import { signTwoFactorChallenge } from "@/lib/auth/twoFactorChallenge";

export const runtime = "nodejs";

function redirectWithError(appUrl: string, message: string) {
  const url = new URL("/login", appUrl);
  url.searchParams.set("error", message);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  const config = getGoogleClientConfig();
  if (!config) {
    return redirectWithError(
      process.env.APP_URL ?? "http://localhost:3000",
      "Google sign-in is not configured."
    );
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  const storedState = req.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  const nextPath = req.cookies.get(GOOGLE_OAUTH_NEXT_COOKIE)?.value ?? "/dashboard";

  const clearCookies = (response: NextResponse) => {
    response.cookies.delete(GOOGLE_OAUTH_STATE_COOKIE);
    response.cookies.delete(GOOGLE_OAUTH_NEXT_COOKIE);
    return response;
  };

  if (oauthError) {
    return clearCookies(
      redirectWithError(config.appUrl, "Google sign-in was cancelled.")
    );
  }

  if (!code || !state || !storedState || state !== storedState) {
    return clearCookies(
      redirectWithError(config.appUrl, "Invalid Google sign-in state. Try again.")
    );
  }

  // Tagged so a failure in Vercel's function logs says which step broke —
  // "Google sign-in failed" alone was previously indistinguishable between
  // a bad GOOGLE_CLIENT_SECRET, a DB error, and a missing JWT_ACCESS_SECRET/
  // TOKEN_PEPPER, all of which land in the same catch below. The
  // user-facing message and status are unchanged either way.
  let stage = "token_exchange";
  try {
    const googleUser = await exchangeGoogleCode(code);

    if (!googleUser.email_verified) {
      return clearCookies(
        redirectWithError(config.appUrl, "Google email is not verified.")
      );
    }

    const email = googleUser.email.toLowerCase();

    stage = "user_lookup";
    let [user] = await db
      .select()
      .from(users)
      .where(eq(users.googleId, googleUser.sub))
      .limit(1);

    if (!user) {
      const [byEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (byEmail) {
        stage = "user_link";
        user = await linkGoogleAccount(byEmail, googleUser);
        if (!byEmail.emailVerifiedAt) {
          // After the response: a slow mail server must not hold up the sign-in.
          after(() =>
            sendGoogleLinkedNotice(email).catch((e) =>
              console.error("sendGoogleLinkedNotice failed", e)
            )
          );
        }
      } else {
        stage = "user_create";
        const [created] = await db
          .insert(users)
          .values({
            email,
            googleId: googleUser.sub,
            name: googleUser.name ?? null,
            passwordHash: null,
            emailVerifiedAt: new Date(),
          })
          .returning();
        user = created;
      }
    }

    const destination = isInternalPath(nextPath) ? nextPath : "/dashboard";

    // Google gets someone past the *first* factor, same as a password does
    // — an account with 2FA enabled still needs its second one, so this
    // sends them to the same code-entry step login/route.ts's password path
    // uses, rather than creating a session directly.
    if (user.totpEnabledAt) {
      stage = "challenge_2fa";
      const challenge = await signTwoFactorChallenge(user.id);
      const url = new URL("/login", config.appUrl);
      url.searchParams.set("challenge", challenge);
      url.searchParams.set("next", destination);
      return clearCookies(NextResponse.redirect(url));
    }

    stage = "create_session";
    await createSession({ id: user.id, email: user.email });

    const response = NextResponse.redirect(new URL(destination, config.appUrl));
    return clearCookies(response);
  } catch (err) {
    console.error(`Google sign-in callback failed at stage "${stage}":`, err);
    return clearCookies(
      redirectWithError(config.appUrl, "Google sign-in failed. Try again.")
    );
  }
}
