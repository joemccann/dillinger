export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAppUrl } from "@/lib/env";
import { getOAuthStateCookieName, verifyOAuthState } from "@/lib/oauth-state";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  const cookieStore = await cookies();
  const stateCookieName = getOAuthStateCookieName("onedrive");
  const expectedState = cookieStore.get(stateCookieName)?.value;
  cookieStore.delete(stateCookieName);

  if (error || !code) {
    return NextResponse.redirect(new URL("/?error=onedrive_auth_failed", request.url));
  }

  if (!verifyOAuthState(expectedState, state)) {
    return NextResponse.redirect(new URL("/?error=onedrive_invalid_state", request.url));
  }

  const clientId = process.env.ONEDRIVE_CLIENT_ID;
  const clientSecret = process.env.ONEDRIVE_CLIENT_SECRET;
  const redirectUri = `${getAppUrl()}/api/onedrive/callback`;

  try {
    // Exchange code for tokens
    // Use /consumers/ for personal Microsoft accounts
    const tokenResponse = await fetch("https://login.microsoftonline.com/consumers/oauth2/v2.0/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId!,
        client_secret: clientSecret!,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      return NextResponse.redirect(new URL("/?error=onedrive_token_failed", request.url));
    }

    const tokens = await tokenResponse.json();

    // Store tokens in HTTP-only cookie
    cookieStore.set("onedrive_token", JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + (tokens.expires_in * 1000),
    }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return NextResponse.redirect(new URL("/?onedrive_connected=true", request.url));
  } catch (error) {
    console.error("OneDrive callback error:", error);
    return NextResponse.redirect(new URL("/?error=onedrive_callback_failed", request.url));
  }
}
