import { lookup as dnsLookup } from "node:dns";
import { lookup } from "node:dns/promises";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, EnvHttpProxyAgent, fetch, type Dispatcher, type RequestInit } from "undici";
import { env } from "../config/env";
import { PermanentError } from "./errors";

/** Private, loopback, link-local and reserved ranges. User-supplied URLs must never reach these. */
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blocked.addSubnet(net, bits, "ipv4");
// Only global unicast (2000::/3) is allowed for IPv6; these are the exceptions inside it.
for (const [net, bits] of [["2001:db8::", 32], ["2002::", 16], ["2001::", 23]] as const) blocked.addSubnet(net, bits, "ipv6");

export function isPublicIp(ip: string) {
  const v = isIP(ip);
  if (v === 4) return !blocked.check(ip, "ipv4");
  if (v === 6) return /^[23]/i.test(ip) && ip.split(":")[0]!.length === 4 && !blocked.check(ip, "ipv6");
  return false;
}

/** Validates at connect time, which also closes the DNS-rebinding gap. */
const guardedLookup: LookupFunction = (host, opts, cb) => {
  dnsLookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err, "", 4);
    if (!addrs.length || addrs.some((a) => !isPublicIp(a.address))) return cb(new Error(`${host} resolves to a private address`), "", 4);
    if (opts.all) return (cb as unknown as (e: null, a: typeof addrs) => void)(null, addrs);
    cb(null, addrs[0]!.address, addrs[0]!.family);
  });
};

let dispatcher: Dispatcher = env.RESEARCH_USE_PROXY ? new EnvHttpProxyAgent() : new Agent({ connect: { lookup: guardedLookup } });
/** Tests only. */
export const setDispatcher = (d: Dispatcher) => { dispatcher = d; };

export async function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new PermanentError("Only http and https addresses are supported.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new PermanentError("Only standard web ports are supported.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) throw new PermanentError("That address is not public.");
  if (isIP(host) && !isPublicIp(host)) throw new PermanentError("That address is not public.");
  // Behind a proxy the connect-time check cannot run here, so check what local DNS says.
  if (env.RESEARCH_USE_PROXY && !isIP(host)) {
    const addrs = await lookup(host, { all: true }).catch(() => []);
    if (addrs.some((a) => !isPublicIp(a.address))) throw new PermanentError("That address is not public.");
  }
}

export interface FetchedPage { url: string; status: number; contentType: string; body: string; ms: number }

export async function readLimited(res: { body: unknown }, max: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  if (res.body) for await (const c of res.body as AsyncIterable<Uint8Array>) {
    size += c.byteLength;
    chunks.push(Buffer.from(c));
    if (size >= max) break;
  }
  return Buffer.concat(chunks).subarray(0, max).toString("utf8");
}

/** Fetches a public page. Every redirect hop is checked again before it is followed. */
export async function fetchPublic(input: string, opts: { method?: "GET" | "HEAD"; maxBytes?: number; timeoutMs?: number; beforeHop?: (u: URL) => Promise<void> } = {}): Promise<FetchedPage> {
  let url = new URL(input);
  const started = performance.now();
  for (let hop = 0; hop < 6; hop++) {
    await assertPublicUrl(url);
    await opts.beforeHop?.(url);
    const res = await fetch(url, {
      dispatcher, method: opts.method ?? "GET", redirect: "manual", signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      headers: { "user-agent": env.RESEARCH_USER_AGENT, accept: "text/html,application/xhtml+xml,text/plain,application/xml;q=0.8,*/*;q=0.5" },
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    const ms = Math.round(performance.now() - started);
    const body = opts.method === "HEAD" ? "" : await readLimited(res, opts.maxBytes ?? 1_500_000);
    return { url: url.href, status: res.status, contentType: res.headers.get("content-type") ?? "", body, ms };
  }
  throw new PermanentError("Too many redirects.");
}

const nextSlot = new Map<string, number>();
/** Keeps at least `gapMs` between calls that share a key, within this process. */
export async function throttle(key: string, gapMs: number) {
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(key) ?? 0);
  nextSlot.set(key, at + gapMs);
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

/** JSON call to a known API host, with spacing and retries on 429/5xx. */
export async function apiJson<T>(name: string, url: string, init: RequestInit & { gapMs?: number; retries?: number } = {}): Promise<T> {
  const { gapMs = 250, retries = 2, headers, ...rest } = init;
  for (let attempt = 0; ; attempt++) {
    await throttle(name, gapMs);
    let failure: string;
    try {
      const res = await fetch(url, { ...rest, dispatcher, signal: AbortSignal.timeout(30_000), headers: { "user-agent": env.RESEARCH_USER_AGENT, accept: "application/json", ...(headers as Record<string, string>) } });
      if (res.ok) return (await res.json()) as T;
      await res.body?.cancel();
      if (res.status === 401 || res.status === 403) throw new PermanentError(`${name} refused the request (HTTP ${res.status}). Check the credentials and API access.`);
      if (res.status !== 429 && res.status < 500) throw new PermanentError(`${name} rejected the request (HTTP ${res.status}).`);
      failure = `HTTP ${res.status}`;
    } catch (e) {
      if (e instanceof PermanentError) throw e;
      failure = e instanceof Error && e.name === "TimeoutError" ? "timed out" : "could not be reached";
    }
    if (attempt >= retries) throw new Error(`${name} ${failure.startsWith("HTTP") ? `failed (${failure})` : failure}.`);
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
}
