import crypto from "node:crypto";

export type OAuthProvider =
  | "github"
  | "google_drive"
  | "onedrive"
  | "dropbox"
  | "bitbucket";

export const OAUTH_STATE_MAX_AGE_SECONDS = 60 * 10; // 10 minutes

export function getOAuthStateCookieName(provider: OAuthProvider): string {
  return `${provider}_oauth_state`;
}

export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function getOAuthStateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
    path: "/",
  };
}

export function verifyOAuthState(
  expectedState: string | undefined | null,
  receivedState: string | undefined | null
): boolean {
  if (!expectedState || !receivedState) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedState, "utf8");
  const receivedBuf = Buffer.from(receivedState, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
