import { SOURCE_LABEL, detectIndustry, type CompanySize, type DiscoveryQuery, type ServiceKey, type SourceKey } from "@onesash/shared";
import * as cheerio from "cheerio";
import { env } from "../../config/env";
import { PermanentError } from "../../lib/errors";
import { apiJson } from "../../lib/http";
import { clean, domainOf, normaliseUrl, truncate } from "../../lib/text";
import { providers } from "../providers";
import type { RawCandidate, SourceAdapter } from "./types";

const TERM: Record<ServiceKey, string> = { WEBSITE: "website developer", AUTOMATION: "automation", SEO: "SEO", SAAS: "software developer" };
const plain = (html: string) => clean(cheerio.load(`<div>${html}</div>`)("div").text());
const topic = (q: DiscoveryQuery) => clean([q.keywords, q.problem, q.service && TERM[q.service]].filter(Boolean).join(" ")) || q.text;

/** Turns a public post into a candidate. The author's name is deliberately not kept. */
function fromPost(source: SourceKey, url: string, title: string, body: string, publishedAt: string | null, reliability: RawCandidate["reliability"]): RawCandidate {
  const text = clean(`${title}. ${body}`);
  const c = providers.opportunity.classify(text);
  return {
    source, sourceUrl: url, name: truncate(title || body, 90), entityType: "PUBLIC_REQUEST", website: null, industry: detectIndustry(text), city: null, address: null, phone: null,
    evidence: truncate(text, 400), opportunityType: c.opportunityType, classification: c.reason, requestedService: c.service ?? null,
    mentionsBudget: c.mentionsBudget, mentionsUrgency: c.mentionsUrgency, reliability, publishedAt,
  };
}

function fromListing(source: SourceKey, l: { url: string; name: string; website: string | null; address: string | null; phone: string | null; evidence: string }, q: DiscoveryQuery): RawCandidate {
  let website: string | null = null;
  try { website = l.website ? normaliseUrl(l.website).href : null; } catch { /* invalid address in the listing */ }
  return {
    source, sourceUrl: l.url, name: l.name, entityType: "ORGANISATION", website, industry: q.industry, city: q.location, address: l.address, phone: l.phone, evidence: l.evidence,
    opportunityType: "POTENTIAL_DEMAND", classification: "Matches the industry and location. Needs research", requestedService: null, mentionsBudget: false, mentionsUrgency: false,
    reliability: source === "GOOGLE_PLACES" ? "HIGH" : "MEDIUM", publishedAt: null,
  };
}

const OSM_TAGS: Record<string, string[]> = {
  "Construction": ['["office"="construction_company"]', '["craft"="builder"]', '["office"="architect"]'],
  "Real estate": ['["office"="estate_agent"]', '["office"="property_management"]'],
  "Manufacturing": ['["man_made"="works"]["name"]', '["industrial"="factory"]'],
  "Healthcare": ['["amenity"~"^(clinic|hospital|dentist)$"]'],
  "Education": ['["amenity"~"^(school|college|language_school|training)$"]', '["office"="educational_institution"]'],
  "Hospitality": ['["tourism"~"^(hotel|guest_house|resort)$"]', '["shop"="travel_agency"]'],
  "Retail": ['["shop"~"^(clothes|furniture|electronics|jewelry|department_store|boutique|shoes)$"]'],
  "Logistics": ['["office"="logistics"]', '["office"="courier"]', '["industrial"="warehouse"]'],
  "Professional services": ['["office"~"^(lawyer|accountant|consulting|tax_advisor|financial_advisor)$"]'],
  "Software and startups": ['["office"~"^(it|coworking)$"]'],
  "Automotive": ['["shop"~"^(car|car_repair|motorcycle)$"]'],
  "Beauty and wellness": ['["shop"~"^(beauty|hairdresser|massage)$"]', '["leisure"="fitness_centre"]'],
  "Food and beverage": ['["amenity"~"^(restaurant|cafe)$"]', '["shop"="bakery"]'],
};

async function searchOsm(q: DiscoveryQuery) {
  const tags = q.industry ? OSM_TAGS[q.industry] : undefined;
  if (!tags || !q.location) throw new PermanentError("OpenStreetMap needs both an industry from the list and a location.");
  const places = await apiJson<{ boundingbox: [string, string, string, string]; display_name: string }[]>("OpenStreetMap geocoder", `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: q.location, format: "jsonv2", limit: "1" })}`, { gapMs: 1100 });
  const box = places[0]?.boundingbox.map(Number);
  if (!box) throw new PermanentError(`OpenStreetMap does not know the location “${q.location}”.`);
  const [s, n, w, e] = box as [number, number, number, number];
  if (n - s > 2.5 || e - w > 2.5) throw new PermanentError("That location is too large. Search by city or district.");
  const query = `[out:json][timeout:25];(${tags.map((t) => `nwr${t}["name"](${s},${w},${n},${e});`).join("")});out tags 60;`;
  const { elements } = await apiJson<{ elements: { type: string; id: number; tags: Record<string, string> }[] }>("OpenStreetMap Overpass", "https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: query }).toString(), headers: { "content-type": "application/x-www-form-urlencoded" }, gapMs: 2000 });
  return elements.map(({ type, id, tags: t }) => fromListing("OPENSTREETMAP", {
    url: `https://www.openstreetmap.org/${type}/${id}`, name: t["name:en"] ?? t.name!, website: t.website ?? t["contact:website"] ?? null, phone: t.phone ?? t["contact:phone"] ?? null,
    address: [t["addr:housenumber"], t["addr:street"], t["addr:suburb"], t["addr:postcode"]].filter(Boolean).join(", ") || null,
    evidence: `Listed on OpenStreetMap in ${q.location}${t.website || t["contact:website"] ? ", with a website" : ". No website is recorded there"}.`,
  }, q)).sort((a, b) => Number(!!b.website) - Number(!!a.website));
}

async function searchPlaces(q: DiscoveryQuery) {
  if (!q.industry && !q.keywords && !q.text) throw new PermanentError("Google listings need an industry or keywords.");
  type P = { displayName: { text: string }; formattedAddress?: string; websiteUri?: string; googleMapsUri: string };
  const textQuery = clean([q.industry ? `${q.industry} companies` : q.keywords || q.text, q.location && `in ${q.location}`].filter(Boolean).join(" "));
  const { places = [] } = await apiJson<{ places?: P[] }>("Google Places", "https://places.googleapis.com/v1/places:searchText", {
    method: "POST", body: JSON.stringify({ textQuery, pageSize: 20 }),
    headers: { "content-type": "application/json", "x-goog-api-key": env.GOOGLE_PLACES_API_KEY!, "x-goog-fieldmask": "places.displayName,places.formattedAddress,places.websiteUri,places.googleMapsUri" },
  });
  return places.map((p) => fromListing("GOOGLE_PLACES", { url: p.googleMapsUri, name: p.displayName.text, website: p.websiteUri ?? null, address: p.formattedAddress ?? null, phone: null, evidence: `Listed on Google Business for “${textQuery}”${p.websiteUri ? ", with a website" : ". No website is listed"}.` }, q));
}

type Brave = { web?: { results: { title: string; url: string; description?: string; page_age?: string }[] } };
const brave = (query: string) => apiJson<Brave>("Brave Search", `https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({ q: truncate(query, 380), count: "20" })}`, { headers: { "x-subscription-token": env.BRAVE_SEARCH_API_KEY! }, gapMs: 1100 }).then((r) => r.web?.results ?? []);

const AGGREGATORS = /(^|\.)(justdial|indiamart|sulekha|linkedin|facebook|instagram|youtube|wikipedia|quora|reddit|clutch|glassdoor|naukri|indeed|yelp|tradeindia|goodfirms|crunchbase|medium)\.(com|org|co|in)$/;
const SIZE_WORDS = { UNKNOWN: "", MICRO: "small", SMALL: "small", MEDIUM: "mid-size", LARGE: "large" };

async function searchWeb(q: DiscoveryQuery) {
  const query = q.intent === "EXPRESSED"
    ? `"looking for" ${topic(q)} ${q.industry ?? ""} ${q.location ?? ""}`
    : `${q.size ? SIZE_WORDS[q.size] : ""} ${q.industry ? `${q.industry} company` : ""} ${q.keywords ?? ""} ${q.location ?? ""}`.trim() || q.text;
  return (await brave(clean(query))).filter((r) => !AGGREGATORS.test(domainOf(r.url))).map((r): RawCandidate => {
    const post = fromPost("WEB_SEARCH", r.url, plain(r.title), plain(r.description ?? ""), r.page_age ?? null, "MEDIUM");
    if (post.opportunityType === "EXISTING_DEMAND") return post;
    return { ...post, entityType: "ORGANISATION", name: truncate(plain(r.title).split(/\s[|–—-]\s/)[0]!, 90), website: new URL(r.url).origin, industry: q.industry ?? post.industry, city: q.location, requestedService: null };
  });
}

const FORUM_SITES = ["indiehackers.com", "community.shopify.com", "webmasterworld.com", "forums.digitalpoint.com", "warriorforum.com"];
const searchForums = async (q: DiscoveryQuery) =>
  (await brave(`${topic(q)} "looking for" (${FORUM_SITES.map((s) => `site:${s}`).join(" OR ")})`)).map((r) => fromPost("PUBLIC_FORUMS", r.url, plain(r.title), plain(r.description ?? ""), r.page_age ?? null, "LOW"));

async function searchHackerNews(q: DiscoveryQuery) {
  type Hit = { objectID: string; title?: string; story_title?: string; story_text?: string; comment_text?: string; created_at: string };
  const since = Math.floor(Date.now() / 1000) - 365 * 86400;
  const params = new URLSearchParams({ query: `looking for ${topic(q)}`, tags: "(story,comment)", numericFilters: `created_at_i>${since}`, hitsPerPage: "40" });
  const { hits } = await apiJson<{ hits: Hit[] }>("Hacker News search", `https://hn.algolia.com/api/v1/search?${params}`);
  return hits.map((h) => {
    const body = plain(h.story_text ?? h.comment_text ?? "");
    return fromPost("STARTUP_COMMUNITIES", `https://news.ycombinator.com/item?id=${h.objectID}`, h.title ?? truncate(body, 80), body, h.created_at, "MEDIUM");
  }).filter((c) => c.opportunityType !== "POTENTIAL_DEMAND");
}

let redditToken: { value: string; until: number } | null = null;
async function searchReddit(q: DiscoveryQuery) {
  if (!redditToken || redditToken.until < Date.now()) {
    const t = await apiJson<{ access_token: string; expires_in: number }>("Reddit", "https://www.reddit.com/api/v1/access_token", {
      method: "POST", body: "grant_type=client_credentials",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + Buffer.from(`${env.REDDIT_CLIENT_ID}:${env.REDDIT_CLIENT_SECRET}`).toString("base64") },
    });
    redditToken = { value: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
  }
  type R = { data: { children: { data: { title: string; selftext: string; permalink: string; created_utc: number; over_18: boolean } }[] } };
  const params = new URLSearchParams({ q: `"looking for" ${topic(q)} ${q.location ?? ""}`.trim(), sort: "new", t: "year", limit: "40", type: "link", raw_json: "1" });
  const res = await apiJson<R>("Reddit", `https://oauth.reddit.com/search?${params}`, { headers: { authorization: `Bearer ${redditToken.value}` }, gapMs: 1000 });
  return res.data.children.filter((c) => !c.data.over_18).map(({ data: d }) => fromPost("REDDIT", `https://www.reddit.com${d.permalink}`, d.title, d.selftext, new Date(d.created_utc * 1000).toISOString(), "MEDIUM")).filter((c) => c.opportunityType !== "POTENTIAL_DEMAND");
}

const EMPLOYEES: Partial<Record<CompanySize, string>> = { MICRO: "1,10", SMALL: "11,50", MEDIUM: "51,250", LARGE: "251,1000000" };
/** One request, so one Apollo credit, for each search. */
async function searchApollo(q: DiscoveryQuery) {
  const tag = q.keywords || q.industry;
  if (!tag) throw new PermanentError("Apollo needs an industry or keywords.");
  type O = { id: string; name: string; website_url?: string | null; primary_domain?: string | null; linkedin_url?: string | null; phone?: string | null };
  const params = new URLSearchParams([["q_organization_keyword_tags[]", tag.toLowerCase()], ["page", "1"], ["per_page", "50"]]);
  if (q.location) params.append("organization_locations[]", q.location);
  const range = q.size && EMPLOYEES[q.size];
  if (range) params.append("organization_num_employees_ranges[]", range);
  const { organizations = [] } = await apiJson<{ organizations?: O[] }>("Apollo", `https://api.apollo.io/api/v1/mixed_companies/search?${params}`, { method: "POST", headers: { "x-api-key": env.APOLLO_API_KEY! }, retries: 0 });
  return organizations.map((o) => {
    const website = o.website_url ?? (o.primary_domain ? `https://${o.primary_domain}` : null);
    return fromListing("APOLLO", { url: `https://app.apollo.io/#/organizations/${o.id}`, name: o.name, website, address: null, phone: o.phone ?? null, evidence: `Listed on Apollo for “${tag}”${q.location ? ` in ${q.location}` : ""}${website ? ", with a website" : ". No website is listed"}.` }, q);
  });
}

async function searchHunter(q: DiscoveryQuery) {
  const query = clean([q.size && SIZE_WORDS[q.size], q.keywords, q.industry, "companies", q.location && `in ${q.location}`].filter(Boolean).join(" "));
  if (!q.industry && !q.keywords) throw new PermanentError("Hunter needs an industry or keywords.");
  const { data } = await apiJson<{ data: { domain: string; organization: string | null }[] }>("Hunter", "https://api.hunter.io/v2/discover", { method: "POST", body: JSON.stringify({ query }), headers: { "content-type": "application/json", "x-api-key": env.HUNTER_API_KEY! }, gapMs: 1300 });
  return data.map((c) => fromListing("HUNTER", { url: `https://hunter.io/search/${c.domain}`, name: c.organization || c.domain, website: `https://${c.domain}`, address: null, phone: null, evidence: `Returned by Hunter for “${query}”.` }, q));
}

export interface FoundContact { fullName: string; designation: string; email: string; sourceUrl: string; profileUrl: string | null }
/** Senior people whose address Hunter saw on a public page. Addresses with no public source, or no name and job title, are left out. */
export async function findContacts(domain: string): Promise<FoundContact[]> {
  type E = { value: string; first_name: string | null; last_name: string | null; position: string | null; linkedin: string | null; sources?: { uri: string }[] };
  const params = new URLSearchParams({ domain, type: "personal", seniority: "senior,executive", limit: "10" });
  const { data } = await apiJson<{ data: { emails: E[] } }>("Hunter", `https://api.hunter.io/v2/domain-search?${params}`, { headers: { "x-api-key": env.HUNTER_API_KEY! }, gapMs: 300, retries: 0 });
  const link = (u: string | null | undefined) => { try { return u ? normaliseUrl(u).href : null; } catch { return null; } };
  return data.emails.flatMap((e) => {
    const sourceUrl = link(e.sources?.[0]?.uri);
    return e.first_name && e.last_name && e.position && sourceUrl ? [{ fullName: `${e.first_name} ${e.last_name}`, designation: e.position, email: e.value.toLowerCase(), sourceUrl, profileUrl: link(e.linkedin) }] : [];
  });
}

const src = (key: SourceKey, a: Omit<SourceAdapter, "key" | "name">): SourceAdapter => ({ key, name: SOURCE_LABEL[key], ...a });

export const adapters: SourceAdapter[] = [
  src("OPENSTREETMAP", { access: "Nominatim and Overpass public APIs", reliability: "MEDIUM", finds: "Business listings", env: [], configured: true, note: "Free, with no key. Coverage varies by city. Data © OpenStreetMap contributors.", search: searchOsm }),
  src("STARTUP_COMMUNITIES", { access: "Public Hacker News search API", reliability: "MEDIUM", finds: "Public requests", env: [], configured: true, note: "Free, with no key. Covers Hacker News posts and comments from the past year.", search: searchHackerNews }),
  src("GOOGLE_PLACES", { access: "Official Places API", reliability: "HIGH", finds: "Business listings", env: ["GOOGLE_PLACES_API_KEY"], configured: !!env.GOOGLE_PLACES_API_KEY, note: "Google limits how long listing details may be stored. Confirm saved details on the company's own site.", search: searchPlaces }),
  src("WEB_SEARCH", { access: "Brave Search API", reliability: "MEDIUM", finds: "Companies and requests", env: ["BRAVE_SEARCH_API_KEY"], configured: !!env.BRAVE_SEARCH_API_KEY, note: "Used because Google's own search API is closed to new customers. Choose a plan that allows results to be stored.", search: searchWeb }),
  src("PUBLIC_FORUMS", { access: "Brave Search API, limited to named forums", reliability: "LOW", finds: "Public requests", env: ["BRAVE_SEARCH_API_KEY"], configured: !!env.BRAVE_SEARCH_API_KEY, note: `Covers ${FORUM_SITES.join(", ")}. Forum pages are not read directly.`, search: searchForums }),
  src("REDDIT", { access: "Official Reddit API", reliability: "MEDIUM", finds: "Public requests", env: ["REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET"], configured: !!(env.REDDIT_CLIENT_ID && env.REDDIT_CLIENT_SECRET), note: "Reddit requires its approval for commercial use of the API.", search: searchReddit }),
  src("APOLLO", { access: "Official Apollo API", reliability: "MEDIUM", finds: "Companies", env: ["APOLLO_API_KEY"], configured: !!env.APOLLO_API_KEY, note: "Each search uses one Apollo credit. Apollo restricts this search on some free accounts.", search: searchApollo }),
  src("HUNTER", { access: "Official Hunter API", reliability: "MEDIUM", finds: "Companies and contacts", env: ["HUNTER_API_KEY"], configured: !!env.HUNTER_API_KEY, note: "Company search is free. “Find contacts” on a business uses Hunter credits.", search: searchHunter }),
  src("COMPANY_WEBSITE", { access: "Direct reading of public pages, within robots.txt", reliability: "HIGH", finds: "Research on one business", env: [], configured: true, note: "Runs when you start research on a business. Logins and blocks are never bypassed." }),
  src("LINKEDIN", { access: "Links you add by hand", reliability: "MEDIUM", finds: "People and companies", env: [], configured: false, note: "LinkedIn prohibits automated collection and has no open search API. Pages are linked, never read." }),
  src("JUSTDIAL", { access: "Links you add by hand", reliability: "MEDIUM", finds: "Business listings", env: [], configured: false, note: "Justdial has no public search API. Pages are linked, never read." }),
];
export const adapterFor = (key: SourceKey) => adapters.find((a) => a.key === key);

/** Recognises which source a pasted link belongs to. The link itself is not opened. */
export function sourceOfUrl(url: string): SourceKey {
  const d = domainOf(url);
  if (/(^|\.)linkedin\.com$/.test(d)) return "LINKEDIN";
  if (/(^|\.)justdial\.com$/.test(d)) return "JUSTDIAL";
  if (/(^|\.)(reddit\.com|redd\.it)$/.test(d)) return "REDDIT";
  if (d === "news.ycombinator.com") return "STARTUP_COMMUNITIES";
  if (/(^|\.)openstreetmap\.org$/.test(d)) return "OPENSTREETMAP";
  if (d === "maps.app.goo.gl" || d.startsWith("maps.google.") || /google\.[a-z.]+\/maps/.test(url)) return "GOOGLE_PLACES";
  return "MANUAL";
}
