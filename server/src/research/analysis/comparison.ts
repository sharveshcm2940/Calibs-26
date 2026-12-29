import type { CellRating, ComparisonResult, ServiceKey, WebsiteSnapshot } from "@onesash/shared";
import { andList } from "../../lib/text";

type Cell = { rating: CellRating; observed: string };
interface Criterion { key: string; label: string; service: ServiceKey; improvement: string; absence?: boolean; read: (s: WebsiteSnapshot) => Cell }

const cell = (rating: CellRating, observed: string): Cell => ({ rating, observed });
const grade = (hits: string[], gaps: string[]): Cell => cell(gaps.length === 0 ? "strong" : hits.length ? "partial" : "absent", [hits.length ? `Has ${andList(hits)}.` : "", gaps.length ? `Missing ${andList(gaps)}.` : ""].filter(Boolean).join(" "));
const split = (items: [string, unknown][]) => grade(items.filter(([, ok]) => ok).map(([l]) => l), items.filter(([, ok]) => !ok).map(([l]) => l));

export const CRITERIA: Criterion[] = [
  { key: "experience", label: "Website experience", service: "WEBSITE", improvement: "Modernise the main templates for phones and secure browsing.", read: (s) => split([["HTTPS", s.https], ["a responsive viewport", s.hasViewport], ["working links", s.brokenLinks.length === 0]]) },
  { key: "discovery", label: "Product and project discovery", service: "WEBSITE", absence: true, improvement: "Publish a browsable catalogue, project or listing section.", read: (s) => split([["a catalogue or listing section", s.catalogueUrl || s.storeUrl], ["site search", s.siteSearch]]) },
  { key: "seo", label: "Search fundamentals", service: "SEO", improvement: "Complete the metadata, sitemap and structured data.", read: (s) => split([["a title", s.title], ["a meta description", s.description], ["structured data", s.hasStructuredData], ["a sitemap", s.hasSitemap]]) },
  { key: "content", label: "Content strategy", service: "SEO", absence: true, improvement: "Start a focused content plan around services and locations.", read: (s) => s.blogUrl ? cell("strong", "Publishes articles or news.") : cell("absent", "No blog, news or resources section found.") },
  { key: "enquiry", label: "Enquiry experience", service: "WEBSITE", absence: true, improvement: "Add a short enquiry form and tappable contact options.", read: (s) => split([["an enquiry form", s.enquiryFormUrl], ["direct contact links", s.phoneLinks || s.whatsapp || s.emails.length]]) },
  { key: "selfservice", label: "Booking and self-service", service: "AUTOMATION", absence: true, improvement: "Offer online booking, quote requests or a customer area.", read: (s) => {
    const hits = [s.bookingUrl && "online booking", s.quoteUrl && "quote requests", s.portalUrl && "a customer login", s.chatWidget && `${s.chatWidget} chat`].filter(Boolean) as string[];
    return hits.length ? cell(hits.length > 1 ? "strong" : "partial", `Has ${andList(hits)}.`) : cell("absent", "No booking, quote, login or chat option found.");
  } },
  { key: "services", label: "Visible services", service: "WEBSITE", absence: true, improvement: "Give each service its own page with proof and an enquiry action.", read: (s) => s.services.length ? cell(s.services.length >= 4 ? "strong" : "partial", s.services.slice(0, 4).join("; ") + ".") : cell("unknown", "No service headings could be read.") },
  { key: "technology", label: "Technology", service: "WEBSITE", improvement: "", read: (s) => s.technologies.length ? cell("unknown", s.technologies.join(", ") + ".") : cell("unknown", "No known platform recognised.") },
];
const RANK: Record<CellRating, number> = { strong: 2, partial: 1, absent: 0, unknown: -1 };

export interface Subject { id: string; name: string; url: string; isProspect: boolean; snapshot: WebsiteSnapshot | null; error: string | null }

export function compareSubjects(subjects: Subject[]): ComparisonResult {
  const criteria = CRITERIA.map((c) => ({
    key: c.key, label: c.label,
    cells: subjects.map((s) => {
      if (!s.snapshot) return { subjectId: s.id, rating: "unknown" as const, observed: s.error ?? "Not read yet." };
      const got = c.read(s.snapshot);
      if (c.absence && s.snapshot.clientRendered && got.rating !== "strong") return { subjectId: s.id, rating: "unknown" as const, observed: "Drawn by JavaScript, so this could not be observed." };
      return { subjectId: s.id, ...got };
    }),
  }));
  const prospect = subjects.find((s) => s.isProspect)!;
  const assessments: ComparisonResult["assessments"] = [];
  for (const c of CRITERIA) {
    if (!c.improvement) continue;
    const cells = criteria.find((x) => x.key === c.key)!.cells;
    const mine = cells.find((x) => x.subjectId === prospect.id)!;
    const rivals = cells.filter((x) => x.subjectId !== prospect.id && x.rating !== "unknown");
    if (mine.rating === "unknown" || !rivals.length) continue;
    const names = (xs: typeof cells) => xs.map((x) => subjects.find((s) => s.id === x.subjectId)!.name).join(" and ");
    const better = rivals.filter((r) => RANK[r.rating] > RANK[mine.rating]);
    const worse = rivals.filter((r) => RANK[r.rating] < RANK[mine.rating]);
    // When part of it exists, name only what is absent.
    const missing = mine.rating === "partial" ? mine.observed.match(/Missing (.+)\.$/)?.[1]?.replace("working links", "fixes for broken links") : null;
    if (better.length) assessments.push({ type: "GAP", title: `${c.label} is behind ${names(better)}`, detail: `${prospect.name}: ${mine.observed} ${names(better.slice(0, 1))}: ${better[0]!.observed}`, improvement: missing ? `Add ${missing}.` : c.improvement, service: c.service });
    else if (worse.length === rivals.length) assessments.push({ type: "ADVANTAGE", title: `${c.label} is ahead of ${names(worse)}`, detail: `${prospect.name}: ${mine.observed}`, improvement: null, service: null });
  }
  return { subjects: subjects.map(({ snapshot: _s, ...rest }) => rest), criteria, assessments };
}
