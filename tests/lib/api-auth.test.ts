// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: { apiKey: { findUnique: vi.fn(), update: vi.fn() } },
}));

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(),
  rateLimitHeaders: vi.fn(() => ({})),
}));

import { validateApiKey } from "@/lib/api-auth";

describe("validateApiKey", () => {
  const originalKey = process.env.DILLINGER_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.DILLINGER_API_KEY;
    } else {
      process.env.DILLINGER_API_KEY = originalKey;
    }
  });

  it("returns 401 when Authorization header is missing or malformed", async () => {
    process.env.DILLINGER_API_KEY = "super-secret-key";
    const req = new NextRequest("http://localhost/api/v1/export/pdf");
    expect((await validateApiKey(req)).error?.status).toBe(401);

    const basicReq = new NextRequest("http://localhost/api/v1/export/pdf", {
      headers: { authorization: "Basic abc" },
    });
    expect((await validateApiKey(basicReq)).error?.status).toBe(401);
  });

  it("returns 503 when DILLINGER_API_KEY is not configured for legacy tokens", async () => {
    delete process.env.DILLINGER_API_KEY;
    const req = new NextRequest("http://localhost/api/v1/export/pdf", {
      headers: { authorization: "Bearer some-legacy-key" },
    });
    expect((await validateApiKey(req)).error?.status).toBe(503);
  });

  it("returns 403 for invalid legacy keys of same or different lengths", async () => {
    process.env.DILLINGER_API_KEY = "super-secret-key";

    const shortReq = new NextRequest("http://localhost/api/v1/export/pdf", {
      headers: { authorization: "Bearer wrong" },
    });
    expect((await validateApiKey(shortReq)).error?.status).toBe(403);

    const sameLenReq = new NextRequest("http://localhost/api/v1/export/pdf", {
      headers: { authorization: "Bearer super-secret-kez" },
    });
    expect((await validateApiKey(sameLenReq)).error?.status).toBe(403);
  });

  it("returns null error for a matching legacy API key", async () => {
    process.env.DILLINGER_API_KEY = "super-secret-key";
    const req = new NextRequest("http://localhost/api/v1/export/pdf", {
      headers: { authorization: "Bearer super-secret-key" },
    });
    expect((await validateApiKey(req)).error).toBeNull();
  });
});
