// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockCookieGet = vi.fn();
const mockCookieSet = vi.fn();
const mockCookieDelete = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => ({
    get: mockCookieGet,
    set: mockCookieSet,
    delete: mockCookieDelete,
  })),
}));

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

interface ProviderSpec {
  name: string;
  env: Record<string, string>;
  stateCookieName: string;
  oauthImport: () => Promise<{ GET: () => Promise<Response> }>;
  callbackImport: () => Promise<{ GET: (req: NextRequest) => Promise<Response> }>;
  callbackPath: string;
  invalidStateQuery: string;
  connectedQuery: string;
  tokenResponseBody: Record<string, unknown>;
}

const PROVIDERS: ProviderSpec[] = [
  {
    name: "github",
    env: { GITHUB_CLIENT_ID: "gh-id", GITHUB_CLIENT_SECRET: "gh-secret" },
    stateCookieName: "github_oauth_state",
    oauthImport: () => import("@/app/api/github/oauth/route"),
    callbackImport: () => import("@/app/api/github/callback/route"),
    callbackPath: "/api/github/callback",
    invalidStateQuery: "github_error=invalid_state",
    connectedQuery: "github_connected=true",
    tokenResponseBody: { access_token: "gh-access" },
  },
  {
    name: "google-drive",
    env: { GOOGLE_CLIENT_ID: "gd-id", GOOGLE_CLIENT_SECRET: "gd-secret" },
    stateCookieName: "google_drive_oauth_state",
    oauthImport: () => import("@/app/api/google-drive/oauth/route"),
    callbackImport: () => import("@/app/api/google-drive/callback/route"),
    callbackPath: "/api/google-drive/callback",
    invalidStateQuery: "error=google_invalid_state",
    connectedQuery: "google_connected=true",
    tokenResponseBody: { access_token: "gd-access", refresh_token: "gd-refresh", expires_in: 3600 },
  },
  {
    name: "onedrive",
    env: { ONEDRIVE_CLIENT_ID: "od-id", ONEDRIVE_CLIENT_SECRET: "od-secret" },
    stateCookieName: "onedrive_oauth_state",
    oauthImport: () => import("@/app/api/onedrive/oauth/route"),
    callbackImport: () => import("@/app/api/onedrive/callback/route"),
    callbackPath: "/api/onedrive/callback",
    invalidStateQuery: "error=onedrive_invalid_state",
    connectedQuery: "onedrive_connected=true",
    tokenResponseBody: { access_token: "od-access", refresh_token: "od-refresh", expires_in: 3600 },
  },
  {
    name: "dropbox",
    env: { DROPBOX_APP_KEY: "dbx-id", DROPBOX_APP_SECRET: "dbx-secret" },
    stateCookieName: "dropbox_oauth_state",
    oauthImport: () => import("@/app/api/dropbox/oauth/route"),
    callbackImport: () => import("@/app/api/dropbox/callback/route"),
    callbackPath: "/api/dropbox/callback",
    invalidStateQuery: "dropbox_error=invalid_state",
    connectedQuery: "dropbox_connected=true",
    tokenResponseBody: { access_token: "dbx-access", refresh_token: "dbx-refresh" },
  },
  {
    name: "bitbucket",
    env: { BITBUCKET_CLIENT_ID: "bb-id", BITBUCKET_CLIENT_SECRET: "bb-secret" },
    stateCookieName: "bitbucket_oauth_state",
    oauthImport: () => import("@/app/api/bitbucket/oauth/route"),
    callbackImport: () => import("@/app/api/bitbucket/callback/route"),
    callbackPath: "/api/bitbucket/callback",
    invalidStateQuery: "error=bitbucket_invalid_state",
    connectedQuery: "bitbucket_connected=true",
    tokenResponseBody: { access_token: "bb-access", refresh_token: "bb-refresh", expires_in: 3600 },
  },
];

describe.each(PROVIDERS)("OAuth state CSRF protection: $name", (provider) => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    vi.clearAllMocks();
    for (const [key, value] of Object.entries(provider.env)) {
      savedEnv[key] = process.env[key];
      process.env[key] = value;
    }
  });

  afterEach(() => {
    for (const key of Object.keys(provider.env)) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it("sets a cryptographic state parameter and matching HttpOnly cookie on /oauth", async () => {
    const { GET } = await provider.oauthImport();
    const response = await GET();

    expect(response.status).toBe(307);
    const location = response.headers.get("location");
    expect(location).toBeTruthy();

    const redirectUrl = new URL(location!);
    const stateParam = redirectUrl.searchParams.get("state");
    expect(stateParam).toMatch(/^[a-f0-9]{64}$/);

    const setCookie = response.headers.get("set-cookie");
    expect(setCookie).toContain(`${provider.stateCookieName}=${stateParam}`);
    expect(setCookie?.toLowerCase()).toContain("httponly");
    expect(setCookie?.toLowerCase()).toContain("samesite=lax");
  });

  it("rejects /callback when state is missing or mismatched without exchanging code", async () => {
    mockCookieGet.mockImplementation((name: string) =>
      name === provider.stateCookieName ? { value: "a".repeat(64) } : undefined
    );

    const { GET } = await provider.callbackImport();
    const request = new NextRequest(
      `http://localhost${provider.callbackPath}?code=attacker-code&state=${"b".repeat(64)}`
    );
    const response = await GET(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain(provider.invalidStateQuery);
    expect(mockCookieDelete).toHaveBeenCalledWith(provider.stateCookieName);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockCookieSet).not.toHaveBeenCalled();
  });

  it("rejects /callback when state cookie is missing", async () => {
    mockCookieGet.mockReturnValue(undefined);

    const { GET } = await provider.callbackImport();
    const request = new NextRequest(
      `http://localhost${provider.callbackPath}?code=attacker-code&state=${"a".repeat(64)}`
    );
    const response = await GET(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain(provider.invalidStateQuery);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exchanges code and clears state cookie when state matches", async () => {
    const validState = "c".repeat(64);
    mockCookieGet.mockImplementation((name: string) =>
      name === provider.stateCookieName ? { value: validState } : undefined
    );
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(provider.tokenResponseBody),
    });

    const { GET } = await provider.callbackImport();
    const request = new NextRequest(
      `http://localhost${provider.callbackPath}?code=valid-code&state=${validState}`
    );
    const response = await GET(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain(provider.connectedQuery);
    expect(mockCookieDelete).toHaveBeenCalledWith(provider.stateCookieName);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockCookieSet).toHaveBeenCalledTimes(1);
  });
});
