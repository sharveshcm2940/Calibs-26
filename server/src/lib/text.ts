import { createHash } from "node:crypto";

export const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
export const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
export const andList = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export const slug = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export function normaliseUrl(input: string): URL {
  const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https addresses are supported.");
  url.hash = "";
  url.username = url.password = "";
  return url;
}
export const domainOf = (url: string) => normaliseUrl(url).hostname.replace(/^www\./, "").toLowerCase();

/** Hosts where many businesses share one domain, so the domain alone is not an identity. */
const SHARED_HOSTS = /(^|\.)(facebook|instagram|linkedin|twitter|x|youtube|justdial|indiamart|google|linktr|reddit|medium|ycombinator)\.(com|ee|in)$/;

export function dedupeKey(b: { name: string; city?: string | null; website?: string | null }) {
  if (b.website) {
    const d = domainOf(b.website);
    if (!SHARED_HOSTS.test(d)) return `d:${d}`;
  }
  const name = slug(b.name).replace(/-(pvt|private|ltd|limited|llp|inc|co|company)(?=-|$)/g, "");
  return `n:${name}|${slug(b.city ?? "")}`;
}
