// @vitest-environment node

import { describe, expect, it } from "vitest";
import { isPrivateOrReservedIp, isSafePdfRequestUrl, type LookupFn } from "@/lib/ssrf";

describe("isPrivateOrReservedIp", () => {
  it.each([
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:169.254.169.254",
    "::ffff:10.0.0.5",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "ff02::1",
    "64:ff9b::169.254.169.254",
  ])("blocks non-public IP %s", (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(true);
  });

  it.each([
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "104.16.132.229",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
  ])("allows public IP %s", (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(false);
  });
});

describe("isSafePdfRequestUrl", () => {
  const publicLookup: LookupFn = async () => [
    { address: "104.16.132.229", family: 4 },
  ];

  const privateLookup: LookupFn = async () => [
    { address: "169.254.169.254", family: 4 },
  ];

  const mixedLookup: LookupFn = async () => [
    { address: "104.16.132.229", family: 4 },
    { address: "127.0.0.1", family: 4 },
  ];

  it("allows about:blank and safe data: image/font URIs", async () => {
    expect(await isSafePdfRequestUrl("about:blank")).toBe(true);
    expect(await isSafePdfRequestUrl("data:image/png;base64,abc")).toBe(true);
    expect(await isSafePdfRequestUrl("data:font/woff2;base64,abc")).toBe(true);
  });

  it("blocks unsafe schemes and unsafe data URIs", async () => {
    expect(await isSafePdfRequestUrl("file:///etc/passwd", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("http://example.com/a.png", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("javascript:alert(1)", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  it("blocks localhost, metadata hostnames, and literal private IPs", async () => {
    expect(await isSafePdfRequestUrl("https://localhost/secret", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("https://foo.localhost/secret", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("https://metadata.google.internal/", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("https://169.254.169.254/latest/meta-data/", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("https://127.0.0.1:8080/", publicLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("https://[::1]/", publicLookup)).toBe(false);
  });

  it("blocks hostnames resolving to private IPs (including mixed DNS responses)", async () => {
    expect(await isSafePdfRequestUrl("https://rebind.example.com/img.png", privateLookup)).toBe(false);
    expect(await isSafePdfRequestUrl("https://mixed.example.com/img.png", mixedLookup)).toBe(false);
  });

  it("allows https URLs resolving strictly to public IPs", async () => {
    expect(
      await isSafePdfRequestUrl(
        "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.9.0-alpha2/katex.min.css",
        publicLookup
      )
    ).toBe(true);
  });
});
