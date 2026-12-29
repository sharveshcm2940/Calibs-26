import { env } from "../config/env";
import { PermanentError } from "./errors";
import { fetchPublic } from "./http";

interface Rule { allow: boolean; path: string }
export interface Robots { rules: Rule[]; sitemaps: string[]; crawlDelayMs: number }

export function parseRobots(text: string, agent: string): Robots {
  const token = agent.split("/")[0]!.toLowerCase();
  const groups: { agents: string[]; rules: Rule[]; delay: number }[] = [];
  const sitemaps: string[] = [];
  let open = false;
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!;
    if (key === "sitemap") { sitemaps.push(value); continue; }
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [], delay: 0 });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
      continue;
    }
    open = false;
    const g = groups.at(-1);
    if (!g) continue;
    if ((key === "allow" || key === "disallow") && value) g.rules.push({ allow: key === "allow", path: value });
    if (key === "crawl-delay") g.delay = (Number(value) || 0) * 1000;
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  const chosen = named.length ? named : groups.filter((g) => g.agents.includes("*"));
  return { rules: chosen.flatMap((g) => g.rules), sitemaps, crawlDelayMs: Math.max(0, ...chosen.map((g) => g.delay)) };
}

export function isAllowed(robots: Robots, url: URL) {
  const path = url.pathname + url.search;
  let best: Rule | null = null;
  for (const r of robots.rules) {
    const re = new RegExp("^" + r.path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$"));
    if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return best?.allow ?? true;
}

const EMPTY: Robots = { rules: [], sitemaps: [], crawlDelayMs: 0 };

/** One instance per research run, so robots.txt is read once per host. */
export class RobotsGate {
  private cache = new Map<string, Promise<Robots>>();
  for(url: URL) {
    let p = this.cache.get(url.origin);
    if (!p) this.cache.set(url.origin, (p = this.load(url.origin)));
    return p;
  }
  private async load(origin: string): Promise<Robots> {
    const res = await fetchPublic(`${origin}/robots.txt`, { maxBytes: 500_000 });
    // RFC 9309: 4xx means no restrictions, 5xx means assume everything is disallowed.
    if (res.status >= 500) throw new Error(`robots.txt is unavailable (HTTP ${res.status}), so the site was not read.`);
    return res.status === 200 ? parseRobots(res.body, env.RESEARCH_USER_AGENT) : EMPTY;
  }
  async allows(url: URL) { return isAllowed(await this.for(url), url); }
  assert = async (url: URL) => {
    if (!(await this.allows(url))) throw new PermanentError(`robots.txt on ${url.hostname} does not allow this page to be read.`);
  };
}
