import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

const ALLOWED_DATA_PREFIXES = [
  "data:image/",
  "data:font/",
  "data:application/font-",
  "data:application/x-font-",
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;

  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const int = ipv4ToInt(ip);
  if (int === null) return true;

  const first = (int >>> 24) & 0xff;
  const second = (int >>> 16) & 0xff;
  const third = (int >>> 8) & 0xff;

  // 0.0.0.0/8 (current network / unspecified)
  if (first === 0) return true;
  // 10.0.0.0/8 (RFC 1918 private)
  if (first === 10) return true;
  // 100.64.0.0/10 (CGNAT / shared address space)
  if (first === 100 && second >= 64 && second <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (first === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (first === 169 && second === 254) return true;
  // 172.16.0.0/12 (RFC 1918 private)
  if (first === 172 && second >= 16 && second <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (first === 192 && second === 0 && third === 0) return true;
  // 192.0.2.0/24 (TEST-NET-1)
  if (first === 192 && second === 0 && third === 2) return true;
  // 192.168.0.0/16 (RFC 1918 private)
  if (first === 192 && second === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (first === 198 && (second === 18 || second === 19)) return true;
  // 198.51.100.0/24 (TEST-NET-2)
  if (first === 198 && second === 51 && third === 100) return true;
  // 203.0.113.0/24 (TEST-NET-3)
  if (first === 203 && second === 0 && third === 113) return true;
  // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved / broadcast)
  if (first >= 224) return true;

  return false;
}

function expandIpv6(ip: string): number[] | null {
  const zoneIndex = ip.indexOf("%");
  const clean = (zoneIndex === -1 ? ip : ip.slice(0, zoneIndex)).toLowerCase();

  // Handle embedded IPv4 suffix (e.g. ::ffff:127.0.0.1)
  let normalized = clean;
  const lastColon = clean.lastIndexOf(":");
  if (lastColon !== -1 && clean.slice(lastColon + 1).includes(".")) {
    const ipv4Int = ipv4ToInt(clean.slice(lastColon + 1));
    if (ipv4Int === null) return null;
    const high = ((ipv4Int >>> 16) & 0xffff).toString(16);
    const low = (ipv4Int & 0xffff).toString(16);
    normalized = `${clean.slice(0, lastColon)}:${high}:${low}`;
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];

  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;

  const full = [...left, ...Array<string>(Math.max(0, missing)).fill("0"), ...right];
  if (full.length !== 8) return null;

  const groups: number[] = [];
  for (const part of full) {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    groups.push(parseInt(part, 16));
  }
  return groups;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const groups = expandIpv6(ip);
  if (!groups) return true;

  const isAllZero = groups.every((g) => g === 0);
  // :: (unspecified)
  if (isAllZero) return true;

  // ::1 (loopback)
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    const ipv4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${(groups[7] >>> 8) & 0xff}.${groups[7] & 0xff}`;
    return isPrivateOrReservedIpv4(ipv4);
  }

  // 64:ff9b::/96 (NAT64 well-known prefix)
  if (
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0
  ) {
    const ipv4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${(groups[7] >>> 8) & 0xff}.${groups[7] & 0xff}`;
    return isPrivateOrReservedIpv4(ipv4);
  }

  // fc00::/7 (Unique Local Addresses)
  if ((groups[0] & 0xfe00) === 0xfc00) return true;

  // fe80::/10 (Link-Local)
  if ((groups[0] & 0xffc0) === 0xfe80) return true;

  // fec0::/10 (Deprecated site-local)
  if ((groups[0] & 0xffc0) === 0xfec0) return true;

  // ff00::/8 (Multicast)
  if ((groups[0] & 0xff00) === 0xff00) return true;

  // 100::/64 (Discard-Only)
  if (
    groups[0] === 0x0100 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0
  ) {
    return true;
  }

  // 2001:db8::/32 (Documentation)
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIpv4(ip);
  if (version === 6) return isPrivateOrReservedIpv6(ip);
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  if (!normalized) return true;
  if (BLOCKED_HOSTNAMES.has(normalized)) return true;
  if (
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".internal")
  ) {
    return true;
  }
  return false;
}

export type LookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

const defaultLookup: LookupFn = async (hostname) => {
  return dns.lookup(hostname, { all: true, verbatim: true });
};

/**
 * Validates whether a URL is safe for server-side headless Chromium to fetch.
 * - Allows `about:blank` (initial page frame)
 * - Allows safe `data:` URIs for images/fonts
 * - Requires `https:` for all network requests (blocks `http:`, `file:`, etc.)
 * - Rejects loopback, link-local (169.254.0.0/16), RFC 1918, ULA, and other
 *   non-public IPv4/IPv6 addresses (including DNS resolution results).
 */
export async function isSafePdfRequestUrl(
  rawUrl: string,
  lookup: LookupFn = defaultLookup
): Promise<boolean> {
  if (rawUrl === "about:blank") {
    return true;
  }

  const lower = rawUrl.toLowerCase();
  if (lower.startsWith("data:")) {
    return ALLOWED_DATA_PREFIXES.some((prefix) => lower.startsWith(prefix));
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  // Strip IPv6 brackets if present
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isBlockedHostname(hostname)) {
    return false;
  }

  if (net.isIP(hostname) !== 0) {
    return !isPrivateOrReservedIp(hostname);
  }

  try {
    const records = await lookup(hostname);
    if (!records.length) {
      return false;
    }
    return records.every((record) => !isPrivateOrReservedIp(record.address));
  } catch {
    return false;
  }
}
