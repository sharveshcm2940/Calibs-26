import * as cheerio from "cheerio";
import type { WebsiteSnapshot } from "@onesash/shared";
import { env } from "../../config/env";
import { PermanentError } from "../../lib/errors";
import { apiJson, fetchPublic, throttle, type FetchedPage } from "../../lib/http";
import { RobotsGate } from "../../lib/robots";
import { clean, normaliseUrl, truncate } from "../../lib/text";

const MAX_PAGES = 7;
const MAX_LINK_CHECKS = 15;

const TECH: [string, RegExp][] = [
  ["WordPress", /wp-content|wp-includes/i], ["Shopify", /cdn\.shopify\.com/i], ["Wix", /static\.wixstatic\.com|wix\.com website builder/i],
  ["Squarespace", /static1?\.squarespace/i], ["Webflow", /assets(-global)?\.website-files\.com|data-wf-page/i], ["WooCommerce", /woocommerce/i],
  ["Magento", /mage\/cookies|Magento_/i], ["Next.js", /\/_next\/static/i], ["Drupal", /drupal-settings-json|\/sites\/default\/files/i], ["Joomla", /\/media\/jui\/|content="Joomla/i],
  ["Google Analytics", /googletagmanager\.com|google-analytics\.com/i], ["Meta Pixel", /connect\.facebook\.net/i], ["HubSpot", /js\.hs-scripts\.com|hsforms/i], ["Zoho", /zohopublic|salesiq\.zoho/i],
];
const CHAT: [string, RegExp][] = [
  ["Intercom", /widget\.intercom\.io/i], ["Tawk.to", /embed\.tawk\.to/i], ["Drift", /js\.driftt\.com/i], ["Crisp", /client\.crisp\.chat/i],
  ["Zendesk", /static\.zdassets\.com/i], ["Zoho SalesIQ", /salesiq\.zoho/i], ["Tidio", /code\.tidio\.co/i], ["Freshchat", /wchat\.freshchat/i],
];

const LINK_HINTS = {
  booking: /\b(book (an? )?(appointment|visit|demo|call|table|now|consultation|site visit)|schedule (an? )?(visit|call|demo|consultation)|appointments?|reserv(e|ation)s?)\b/i,
  quote: /\b(request (an? )?(quote|quotation|estimate)|get (an? )?(free )?(quote|quotation|estimate)|quotation|rfq)\b/i,
  portal: /\b(log ?in|sign ?in|my account|(client|customer|dealer|partner|patient|student|resident) (portal|login|area)|track (your |my )?(order|shipment|application))\b/i,
  store: /\b(cart|basket|checkout|shop( now| online)?|buy (now|online)|online store|order online)\b/i,
  catalogue: /\b(products?|catalog(ue)?|collections?|projects?|properties|listings?|portfolio|menu|courses?|inventory)\b/i,
  blog: /\b(blog|news|insights|articles|resources|case studies)\b/i,
  careers: /\b(careers?|jobs|join (us|our team)|we'?re hiring|vacanc(y|ies)|openings)\b/i,
  contact: /\b(contact( us)?|get in touch|reach us|enquir(y|e)|inquir(y|e))\b/i,
  about: /\b(about( us)?|our (story|team|people|leadership)|leadership|management|team|directors|founders?)\b/i,
  services: /\b(services|solutions|what we do|products)\b/i,
};
const BOOKING_HOSTS = /calendly\.com|cal\.com|acuityscheduling|setmore|simplybook|practo\.com|zoho\.\w+\/bookings|opentable|fresha\.com/i;

const ROLE = /^(?:(?:co-?)?founder|(?:founder|co-?founder|chairman|president|owner|proprietor)\s*(?:&|and|,|\/)\s*[a-z &]+|chief (?:executive|technology|marketing|operating|operations|information) officer|ceo|cto|cmo|coo|cio|managing director|managing partner|(?:marketing|operations|technology|technical|executive|sales) (?:director|head|manager)|director(?: of)? (?:marketing|operations|technology)|head of (?:marketing|operations|technology|engineering|it|growth)|director|owner|proprietor|chairman|president)$/i;
const NAME = /^(?:(?:mr|mrs|ms|dr|er|ar|prof|shri|smt)\.?\s+)?\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){1,3}$/u;
const NOT_NAME = /\b(our|team|meet|the|about|contact|services?|director|manager|founder|officer|leadership|limited|ltd|pvt|company|group|message|vision|mission|read|more|head|board)\b/i;

export const isRole = (s: string) => ROLE.test(s);
export const isPersonName = (s: string) => s.length < 50 && NAME.test(s) && !NOT_NAME.test(s);

type Links = { text: string; url: URL }[];
export interface ParsedPage { $: cheerio.CheerioAPI; url: URL; html: string; links: Links; text: string }

const VOID_OR_IMPLIED = new Set("area base br col embed hr img input link meta param source track wbr p li dt dd tr td th thead tbody tfoot option optgroup colgroup rp rt html head body".split(" "));
const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);
/** Extremely nested markup makes the HTML libraries very slow, so it is refused before parsing. Reads the text once. */
export function isTooNested(html: string, limit = 400) {
  const lower = html.toLowerCase();
  const tag = /<(\/?)([a-z][a-z0-9-]*)([^>]*)/g;
  let depth = 0;
  let svg = 0;
  for (let m = tag.exec(lower); m; m = tag.exec(lower)) {
    const [, closing, name, rest] = m as unknown as [string, string, string, string];
    if (VOID_OR_IMPLIED.has(name)) continue;
    if (!closing && RAW_TEXT.has(name) && !svg) {
      const end = lower.indexOf(`</${name}`, tag.lastIndex);
      if (end < 0) return false;
      tag.lastIndex = end + name.length + 2;
      continue;
    }
    // "/>" closes an element only inside SVG. HTML ignores it.
    if (!closing && svg && rest.endsWith("/")) continue;
    if (name === "svg") svg = Math.max(0, svg + (closing ? -1 : 1));
    depth = Math.max(0, depth + (closing ? -1 : 1));
    if (depth > limit) return true;
  }
  return false;
}

export function parsePage(html: string, pageUrl: string): ParsedPage {
  if (isTooNested(html)) throw new PermanentError("The page markup is nested too deeply to read safely.");
  const $ = cheerio.load(html);
  const base = new URL($("base[href]").attr("href") || pageUrl, pageUrl);
  const links: Links = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")!.trim();
    if (/^(javascript|data):/i.test(href) || href.startsWith("#")) return;
    try { links.push({ text: truncate(clean($(el).text()) || clean($(el).attr("aria-label")) || clean($(el).attr("title")), 90), url: new URL(href, base) }); } catch { /* malformed link */ }
  });
  const body = $("body").clone();
  body.find("script,style,noscript,template,svg").remove();
  // Block elements would otherwise run words together.
  body.find("p,div,li,h1,h2,h3,h4,td,br,section").append(" ");
  return { $, url: new URL(pageUrl), html, links, text: clean(body.text()) };
}

function hasEnquiryForm({ $ }: ParsedPage) {
  return $("form").toArray().some((f) => {
    const form = $(f);
    if (form.find('input[type="password"]').length || form.attr("role") === "search") return false;
    const fields = form.find("input,textarea").toArray().map((i) => `${$(i).attr("type")} ${$(i).attr("name")} ${$(i).attr("placeholder")} ${$(i).attr("id")}`).join(" ").toLowerCase();
    const contact = /email|phone|mobile|tel/.test(fields);
    // A lone email field is a newsletter sign-up, not an enquiry form.
    return form.find("textarea").length > 0 ? contact || /message|enquir|inquir|comment/.test(fields) : contact && /name/.test(fields);
  }) || /forms\.gle|docs\.google\.com\/forms|typeform\.com|hsforms|jotform/i.test($("iframe").toArray().map((i) => $(i).attr("src") ?? "").join(" "));
}

export function extractPeople(p: ParsedPage): WebsiteSnapshot["people"] {
  const out = new Map<string, { name: string; role: string; url: string }>();
  const add = (name: string, role: string) => { if (isPersonName(name) && !out.has(name.toLowerCase())) out.set(name.toLowerCase(), { name, role: truncate(role, 80), url: p.url.href }); };
  p.$('script[type="application/ld+json"]').each((_, el) => {
    const walk = (node: unknown, role?: string): void => {
      if (Array.isArray(node)) return node.forEach((n) => walk(n, role));
      if (!node || typeof node !== "object") return;
      const o = node as Record<string, unknown>;
      const type = String(o["@type"] ?? "");
      const title = clean(typeof o.jobTitle === "string" ? o.jobTitle : role);
      if ((type === "Person" || role) && typeof o.name === "string" && isRole(title)) add(clean(o.name), title);
      for (const [k, v] of Object.entries(o)) if (typeof v === "object") walk(v, k === "founder" || k === "founders" ? "Founder" : undefined);
    };
    try { walk(JSON.parse(p.$(el).text())); } catch { /* invalid JSON-LD */ }
  });
  // A short element holding only a job title, next to a heading holding only a name.
  p.$("p,span,h3,h4,h5,h6,div,small,strong,em").each((_, el) => {
    const node = p.$(el);
    const role = clean(node.text());
    if (role.length > 60 || !isRole(role) || node.children().length > 1) return;
    for (const n of [node.prev(), node.next(), node.parent().prev()]) {
      const name = clean(n.text());
      if (name && isPersonName(name)) { add(name, role); return; }
    }
  });
  return [...out.values()].slice(0, 12);
}

export function analysePages(pages: { page: ParsedPage; status: number; ms: number; bytes: number }[], extra: Pick<WebsiteSnapshot, "requestedUrl" | "hasSitemap" | "linksChecked" | "brokenLinks" | "pageSpeed" | "limitations">): WebsiteSnapshot {
  const home = pages[0]!;
  const { $, url } = home.page;
  const parsed = pages.map((p) => p.page);
  const allHtml = parsed.map((p) => p.html).join("\n");
  const allLinks = parsed.flatMap((p) => p.links);
  const sameSite = (u: URL) => u.hostname.replace(/^www\./, "") === url.hostname.replace(/^www\./, "");
  const find = (re: RegExp, external = false) => allLinks.find((l) => /^https?:$/.test(l.url.protocol) && (external || sameSite(l.url)) && (re.test(l.text) || re.test(decodeSafe(l.url.pathname).replace(/[-_/]+/g, " "))))?.url.href ?? null;
  const images = $("img").toArray();
  const robots = ($('meta[name="robots"]').attr("content") ?? "").toLowerCase();
  const words = home.page.text.split(" ").filter(Boolean).length;
  const emails = new Set<string>();
  for (const l of allLinks) if (l.url.protocol === "mailto:") { const e = decodeSafe(l.url.pathname).trim().toLowerCase(); if (e.includes("@")) emails.add(e); }
  const people = new Map(parsed.flatMap(extractPeople).map((p) => [p.name.toLowerCase(), p]));
  const services = parsed.filter((p) => p !== home.page && LINK_HINTS.services.test(p.url.pathname.replace(/[-_/]+/g, " "))).flatMap((p) => p.$("h2,h3").toArray().map((h) => clean(p.$(h).text()))).filter((t) => t.length > 3 && t.length < 70);
  return {
    requestedUrl: extra.requestedUrl, finalUrl: url.href, https: url.protocol === "https:", statusCode: home.status, responseMs: home.ms, htmlBytes: home.bytes,
    title: truncate(clean($("head title").first().text()), 200) || null,
    description: truncate(clean($('meta[name="description"]').attr("content") ?? $('meta[property="og:description"]').attr("content")), 400) || null,
    h1: $("h1").toArray().map((h) => truncate(clean($(h).text()), 160)).filter(Boolean).slice(0, 5),
    lang: $("html").attr("lang") ?? null,
    hasViewport: /width\s*=\s*device-width/i.test($('meta[name="viewport"]').attr("content") ?? ""),
    hasCanonical: $('link[rel="canonical"]').length > 0,
    hasStructuredData: $('script[type="application/ld+json"],[itemtype]').length > 0,
    hasOpenGraph: $('meta[property="og:title"]').length > 0,
    indexable: !robots.includes("noindex"),
    hasSitemap: extra.hasSitemap,
    imagesTotal: images.length,
    imagesMissingAlt: images.filter((i) => $(i).attr("alt") === undefined).length,
    navLinks: new Set($("nav a[href], header a[href]").toArray().map((a) => $(a).attr("href"))).size,
    wordCount: words,
    enquiryFormUrl: parsed.find(hasEnquiryForm)?.url.href ?? null,
    phoneLinks: allLinks.filter((l) => l.url.protocol === "tel:").length,
    emails: [...emails].slice(0, 10),
    whatsapp: allLinks.some((l) => /(^|\.)(wa\.me|whatsapp\.com)$/.test(l.url.hostname)),
    bookingUrl: allLinks.find((l) => BOOKING_HOSTS.test(l.url.href))?.url.href ?? find(LINK_HINTS.booking),
    quoteUrl: find(LINK_HINTS.quote), portalUrl: find(LINK_HINTS.portal, true), storeUrl: find(LINK_HINTS.store), catalogueUrl: find(LINK_HINTS.catalogue),
    blogUrl: find(LINK_HINTS.blog), careersUrl: find(LINK_HINTS.careers),
    chatWidget: CHAT.find(([, re]) => re.test(allHtml))?.[0] ?? null,
    siteSearch: $('input[type="search"],form[role="search"],input[name="s"],input[name="q"]').length > 0,
    technologies: TECH.filter(([, re]) => re.test(allHtml)).map(([n]) => n),
    services: [...new Set(services)].slice(0, 12),
    pages: pages.map((p) => ({ url: p.page.url.href, title: truncate(clean(p.page.$("title").first().text()), 120) || null, status: p.status })),
    linksChecked: extra.linksChecked, brokenLinks: extra.brokenLinks,
    people: [...people.values()],
    clientRendered: words < 60 && $("script[src]").length > 0,
    pageSpeed: extra.pageSpeed,
    limitations: extra.limitations,
  };
}

function decodeSafe(s: string) { try { return decodeURIComponent(s); } catch { return s; } }

async function pageSpeed(url: string): Promise<WebsiteSnapshot["pageSpeed"]> {
  const q = new URLSearchParams({ url, strategy: "mobile", key: env.PAGESPEED_API_KEY! });
  for (const c of ["performance", "seo", "accessibility"]) q.append("category", c);
  type R = { lighthouseResult: { categories: Record<string, { score: number | null }>; audits: Record<string, { numericValue?: number }> } };
  const { lighthouseResult: r } = await apiJson<R>("PageSpeed Insights", `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { retries: 1 });
  const pct = (k: string) => Math.round((r.categories[k]?.score ?? 0) * 100);
  return { performance: pct("performance"), seo: pct("seo"), accessibility: pct("accessibility"), lcpMs: r.audits["largest-contentful-paint"]?.numericValue ?? null };
}

/** Reads a small number of public pages, one at a time, within robots.txt. */
export async function analyseWebsite(input: string): Promise<WebsiteSnapshot> {
  const start = normaliseUrl(input);
  const gate = new RobotsGate();
  const limitations: string[] = [];
  const get = async (u: string, method: "GET" | "HEAD" = "GET"): Promise<FetchedPage> => {
    const url = new URL(u);
    const { crawlDelayMs } = await gate.for(url);
    await throttle(`site:${url.host}`, Math.min(Math.max(700, crawlDelayMs), 10_000));
    return fetchPublic(u, { method, beforeHop: gate.assert });
  };

  const home = await get(start.href);
  if (home.status === 401 || home.status === 403) throw new PermanentError(`The site refused access (HTTP ${home.status}). It was not bypassed.`);
  if (home.status === 429) throw new Error("The site is limiting requests. The job will try again later.");
  if (home.status >= 400) throw new Error(`The homepage returned HTTP ${home.status}.`);
  if (!/html/i.test(home.contentType)) throw new PermanentError("That address does not return a web page.");

  const homePage = parsePage(home.body, home.url);
  const host = homePage.url.hostname.replace(/^www\./, "");
  const internal = [...new Map(homePage.links.filter((l) => /^https?:$/.test(l.url.protocol) && l.url.hostname.replace(/^www\./, "") === host && !/\.(pdf|jpe?g|png|zip|docx?|xlsx?|mp4)$/i.test(l.url.pathname))
    .map((l) => { const u = new URL(l.url); u.hash = ""; return [u.href, { ...l, url: u }] as const; })).values()].filter((l) => l.url.href !== homePage.url.href);

  const picked: string[] = [];
  for (const re of [LINK_HINTS.contact, LINK_HINTS.about, LINK_HINTS.services, /\b(team|leadership|management)\b/i, LINK_HINTS.booking, LINK_HINTS.catalogue]) {
    const hit = internal.find((l) => !picked.includes(l.url.href) && (re.test(l.text) || re.test(decodeSafe(l.url.pathname).replace(/[-_/]+/g, " "))));
    if (hit && picked.length < MAX_PAGES - 1) picked.push(hit.url.href);
  }

  const pages = [{ page: homePage, status: home.status, ms: home.ms, bytes: Buffer.byteLength(home.body) }];
  const broken: WebsiteSnapshot["brokenLinks"] = [];
  let checked = 0;
  for (const u of picked) {
    if (!(await gate.allows(new URL(u)))) { limitations.push(`robots.txt excludes ${new URL(u).pathname}`); continue; }
    try {
      const r = await get(u);
      checked++;
      if (r.status === 404 || r.status === 410) broken.push({ url: u, status: r.status });
      else if (r.status < 400 && /html/i.test(r.contentType)) pages.push({ page: parsePage(r.body, r.url), status: r.status, ms: r.ms, bytes: Buffer.byteLength(r.body) });
    } catch { limitations.push(`${new URL(u).pathname} could not be read`); }
  }
  for (const l of internal.filter((l) => !picked.includes(l.url.href)).slice(0, MAX_LINK_CHECKS)) {
    if (!(await gate.allows(l.url))) continue;
    try {
      let r = await get(l.url.href, "HEAD");
      // Some servers answer HEAD incorrectly, so confirm before calling a link broken.
      if (r.status === 404 || r.status === 410) r = await get(l.url.href);
      checked++;
      if (r.status === 404 || r.status === 410) broken.push({ url: l.url.href, status: r.status });
    } catch { /* unreachable is not proof of a broken link */ }
  }

  const robots = await gate.for(homePage.url);
  let hasSitemap = robots.sitemaps.length > 0;
  if (!hasSitemap) hasSitemap = await get(`${homePage.url.origin}/sitemap.xml`).then((r) => r.status === 200 && /<(urlset|sitemapindex)/i.test(r.body), () => false);

  let speed: WebsiteSnapshot["pageSpeed"] = null;
  if (env.PAGESPEED_API_KEY) speed = await pageSpeed(homePage.url.href).catch((e: Error) => { limitations.push(e.message); return null; });
  else limitations.push("Lighthouse scores were not collected because no PageSpeed key is set");

  const snap = analysePages(pages, { requestedUrl: start.href, hasSitemap, linksChecked: checked, brokenLinks: broken, pageSpeed: speed, limitations });
  if (snap.clientRendered) limitations.push("The page is drawn by JavaScript, so features may exist that the HTML does not show");
  return snap;
}
