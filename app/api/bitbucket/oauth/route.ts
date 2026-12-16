export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/env";
import {
  generateOAuthState,
  getOAuthStateCookieName,
  getOAuthStateCookieOptions,
} from "@/lib/oauth-state";

export async function GET() {
  const clientId = process.env.BITBUCKET_CLIENT_ID;

  if (!clientId) {
    return NextResponse.json(
      { error: "Bitbucket not configured" },
      { status: 500 }
    );
  }

  const redirectUri = `${getAppUrl()}/api/bitbucket/callback`;
  const state = generateOAuthState();

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "account repository",
    state,
  });

  const authUrl = `https://bitbucket.org/site/oauth2/authorize?${params.toString()}`;

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(
    getOAuthStateCookieName("bitbucket"),
    state,
    getOAuthStateCookieOptions()
  );

  return response;
}
