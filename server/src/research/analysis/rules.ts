import type { Level, ServiceKey, WebsiteSnapshot } from "@onesash/shared";
import { andList } from "../../lib/text";

export interface FindingDraft {
  ruleKey: string; category: string; service: ServiceKey; observation: string; evidence: { key: string; statement: string; url: string }[];
  problem: string; impact: string; improvement: string; confidence: Level; severity: Level;
}
export interface RuleContext { industry: string | null; snapshot: WebsiteSnapshot }

interface Rule {
  key: string; category: string; service: ServiceKey;
  /** True when the rule reports something missing, which JavaScript rendering can hide. */
  absence?: boolean;
  industries?: RegExp;
  problem: string; impact: string; improvement: string;
  test: (s: WebsiteSnapshot) => { observation: string; url?: string; confidence: Level; severity: Level } | null;
}

const BOOKING = /health|clinic|dental|beauty|wellness|salon|fitness|hospitality|hotel|restaurant|food|education|professional|real estate|automotive/i;
const CATALOGUE = /retail|manufactur|real estate|automotive|construction|education|food/i;
const QUOTES = /construction|manufactur|logistics|professional|automotive/i;
const PORTAL = /logistics|manufactur|education|health|real estate|software|construction/i;
const n = (s: WebsiteSnapshot) => `${s.pages.length} page${s.pages.length === 1 ? "" : "s"} read`;

export const RULES: Rule[] = [
  {
    key: "no-enquiry-form", category: "Enquiry journey", service: "WEBSITE", absence: true,
    test: (s) => s.enquiryFormUrl ? null : { observation: `No enquiry form was found on the ${n(s)}.`, confidence: s.pages.length >= 3 ? "HIGH" : "MEDIUM", severity: "HIGH" },
    problem: "Interested visitors have to phone or write an email from scratch.",
    impact: "Observed digital friction: some visitors may leave without making contact, especially outside working hours.",
    improvement: "Add a short enquiry form on the main service pages, with an instant acknowledgement.",
  },
  {
    key: "manual-enquiry-handling", category: "Operations", service: "AUTOMATION", absence: true,
    test: (s) => !s.bookingUrl && !s.chatWidget && !s.portalUrl && (s.phoneLinks > 0 || s.whatsapp || s.emails.length > 0 || !!s.enquiryFormUrl) && !s.technologies.some((t) => t === "HubSpot" || t === "Zoho")
      ? { observation: `Contact runs through ${[s.enquiryFormUrl && "a web form", s.phoneLinks && "phone links", s.whatsapp && "WhatsApp", s.emails.length && "email"].filter(Boolean).join(", ")}, with no visible CRM, chat or booking tool.`, confidence: "LOW", severity: "HIGH" } : null,
    problem: "Enquiries may be sorted, answered and followed up by hand.",
    impact: "Possible operational inefficiency: replies may be slower and follow-ups harder to track. Requires further validation.",
    improvement: "Collect every enquiry in one place, assign it automatically and send timed follow-ups.",
  },
  {
    key: "no-booking", category: "Operations", service: "AUTOMATION", absence: true, industries: BOOKING,
    test: (s) => s.bookingUrl ? null : { observation: `No online booking or appointment option was found on the ${n(s)}.`, confidence: s.pages.length >= 3 ? "MEDIUM" : "LOW", severity: "HIGH" },
    problem: "Customers have to call or message to agree a time.",
    impact: "Possible operational inefficiency: staff time may go into scheduling, and out-of-hours requests may wait.",
    improvement: "Offer online booking that is connected to the team calendar, with reminders.",
  },
  {
    key: "no-quote-workflow", category: "Operations", service: "AUTOMATION", absence: true, industries: QUOTES,
    test: (s) => s.quoteUrl ? null : { observation: "No quotation or estimate request route is visible.", confidence: "MEDIUM", severity: "MEDIUM" },
    problem: "Quotation details may be gathered through repeated calls and messages.",
    impact: "Potential opportunity: a structured request could shorten the time to a first quote. Requires further validation.",
    improvement: "Add a guided quote request that captures scope, location and timing, and feeds a quotation template.",
  },
  {
    key: "no-self-service", category: "Customer self-service", service: "SAAS", absence: true, industries: PORTAL,
    test: (s) => s.portalUrl ? null : { observation: "No customer login, order tracking or project status area is visible.", confidence: "MEDIUM", severity: "MEDIUM" },
    problem: "Customers may need to contact staff for routine updates and documents.",
    impact: "Potential opportunity: a customer portal could reduce repeated status requests. Requires further validation.",
    improvement: "Scope a small portal for status, documents and requests, starting with the most frequent question.",
  },
  {
    key: "weak-discovery", category: "Product discovery", service: "WEBSITE", absence: true, industries: CATALOGUE,
    test: (s) => s.catalogueUrl || s.storeUrl ? null : { observation: "No product, project or listing section could be found from the homepage.", confidence: "MEDIUM", severity: "HIGH" },
    problem: "Visitors cannot browse what the business offers.",
    impact: "Observed digital friction: buyers comparing suppliers may not find enough detail to shortlist this one.",
    improvement: "Publish a structured catalogue with filters and a clear enquiry action on each item.",
  },
  {
    key: "not-mobile-ready", category: "Mobile usability", service: "WEBSITE",
    test: (s) => s.hasViewport ? null : { observation: "The homepage has no responsive viewport setting, so phones show a shrunken desktop layout.", confidence: "HIGH", severity: "HIGH" },
    problem: "The site is hard to read and use on a phone.",
    impact: "Observed digital friction for every mobile visitor. It can also hold back mobile search results.",
    improvement: "Rebuild the main templates with a responsive layout.",
  },
  {
    key: "no-https", category: "Trust and security", service: "WEBSITE",
    test: (s) => s.https ? null : { observation: "The homepage loads over plain HTTP, and browsers mark it as not secure.", confidence: "HIGH", severity: "HIGH" },
    problem: "Visitors see a security warning before they enter any details.",
    impact: "Observed digital friction: the warning may discourage enquiries.",
    improvement: "Install a certificate and redirect all traffic to HTTPS.",
  },
  {
    key: "slow-performance", category: "Page performance", service: "WEBSITE",
    test: (s) => s.pageSpeed
      ? s.pageSpeed.performance < 50 ? { observation: `Lighthouse gives mobile performance ${s.pageSpeed.performance} out of 100.`, confidence: "HIGH", severity: "HIGH" } : null
      : s.responseMs > 3000 ? { observation: `The homepage HTML took ${(s.responseMs / 1000).toFixed(1)} seconds to arrive in one test.`, confidence: "LOW", severity: "MEDIUM" } : null,
    problem: "Pages may take a long time to become usable.",
    impact: "Observed digital friction: slow pages may lose visitors on mobile connections.",
    improvement: "Compress images, remove unused scripts and review hosting.",
  },
  {
    key: "broken-links", category: "Navigation", service: "WEBSITE",
    test: (s) => s.brokenLinks.length ? { observation: `${s.brokenLinks.length} of ${s.linksChecked} internal links checked lead to a missing page.`, url: s.brokenLinks[0]!.url, confidence: "HIGH", severity: s.brokenLinks.length > 2 ? "MEDIUM" : "LOW" } : null,
    problem: "Visitors reach dead ends while browsing.",
    impact: "Observed digital friction that can also waste search engine crawling.",
    improvement: "Fix or redirect the broken addresses and add a regular link check.",
  },
  {
    key: "hard-to-contact", category: "Contact accessibility", service: "WEBSITE", absence: true,
    test: (s) => s.phoneLinks || s.emails.length || s.whatsapp ? null : { observation: "No tappable phone number, email address or WhatsApp link was found.", confidence: "MEDIUM", severity: "MEDIUM" },
    problem: "Contact details are missing, or cannot be used with one tap.",
    impact: "Observed digital friction at the moment a visitor is ready to talk.",
    improvement: "Put tappable contact options in the header and footer.",
  },
  {
    key: "not-indexable", category: "Search fundamentals", service: "SEO",
    test: (s) => s.indexable ? null : { observation: "The homepage tells search engines not to index it.", confidence: "HIGH", severity: "HIGH" },
    problem: "The homepage is excluded from search results.",
    impact: "Potential opportunity: people searching for the business may not find this page at all.",
    improvement: "Confirm whether the noindex setting is intended and remove it if not.",
  },
  {
    key: "weak-metadata", category: "Search fundamentals", service: "SEO",
    test: (s) => {
      const gaps = [!s.title && "a page title", s.title && s.title.length < 15 && "a descriptive title", !s.description && "a meta description", s.h1.length === 0 && !s.clientRendered && "a main heading"].filter(Boolean) as string[];
      return gaps.length ? { observation: `The homepage is missing ${andList(gaps)}.`, confidence: "HIGH", severity: gaps.length > 1 ? "HIGH" : "MEDIUM" } : null;
    },
    problem: "Search engines get a weak description of what the business does.",
    impact: "Potential opportunity: search listings may be less relevant and less clicked.",
    improvement: "Write titles, descriptions and headings around the services and locations customers search for.",
  },
  {
    key: "no-structured-search-setup", category: "Search fundamentals", service: "SEO",
    test: (s) => !s.hasStructuredData && !s.hasSitemap ? { observation: "The site has no structured data on its homepage and no discoverable sitemap.", confidence: "HIGH", severity: "MEDIUM" } : null,
    problem: "Search engines have to guess the business type, location and page list.",
    impact: "Potential opportunity: richer local and service results may be out of reach.",
    improvement: "Publish a sitemap and add organisation, local business and service markup.",
  },
  {
    key: "no-content", category: "Content", service: "SEO", absence: true,
    test: (s) => s.blogUrl ? null : { observation: "No blog, news or resources section was found.", confidence: "MEDIUM", severity: "MEDIUM" },
    problem: "The site has few pages that could answer what customers search for.",
    impact: "Potential opportunity: search visibility may depend almost entirely on the brand name.",
    improvement: "Plan a small set of service and location pages, followed by useful articles.",
  },
  {
    key: "missing-alt-text", category: "Accessibility", service: "SEO",
    test: (s) => s.imagesTotal >= 5 && s.imagesMissingAlt / s.imagesTotal > 0.4 ? { observation: `${s.imagesMissingAlt} of ${s.imagesTotal} homepage images have no alternative text.`, confidence: "HIGH", severity: "LOW" } : null,
    problem: "Screen readers and image search cannot interpret these images.",
    impact: "Observed digital friction for some visitors, and weaker image search.",
    improvement: "Add concise descriptions to meaningful images.",
  },
];

const lower: Record<Level, Level> = { HIGH: "MEDIUM", MEDIUM: "LOW", LOW: "LOW" };

export function detectFindings({ industry, snapshot }: RuleContext): FindingDraft[] {
  return RULES.flatMap((r) => {
    if (r.industries && !(industry && r.industries.test(industry))) return [];
    // An empty HTML shell proves nothing about what is missing.
    if (r.absence && snapshot.clientRendered) return [];
    const hit = r.test(snapshot);
    if (!hit) return [];
    const partial = r.absence && snapshot.limitations.some((l) => /could not be read|excludes/.test(l));
    return [{
      ruleKey: r.key, category: r.category, service: r.service, observation: hit.observation, problem: r.problem, impact: r.impact, improvement: r.improvement,
      severity: hit.severity, confidence: partial ? lower[hit.confidence] : hit.confidence,
      evidence: [{ key: `rule:${r.key}`, statement: hit.observation, url: hit.url ?? snapshot.finalUrl }],
    }];
  });
}

/** Neutral facts worth keeping even when nothing is wrong. */
export function observedFacts(s: WebsiteSnapshot): { key: string; statement: string; url: string }[] {
  const f: { key: string; statement: string; url: string }[] = [];
  const add = (key: string, statement: string | null | false, url = s.finalUrl) => { if (statement) f.push({ key: `site:${key}`, statement, url }); };
  add("title", s.title && `The homepage title is “${s.title}”.`);
  add("tech", s.technologies.length > 0 && `The page source references ${s.technologies.join(", ")}.`);
  if (s.enquiryFormUrl) add("form", "An enquiry form is available.", s.enquiryFormUrl);
  if (s.bookingUrl) add("booking", "An online booking route is available.", s.bookingUrl);
  if (s.storeUrl) add("store", "Online shopping links are present.", s.storeUrl);
  if (s.portalUrl) add("portal", "A login or tracking link is present.", s.portalUrl);
  if (s.careersUrl) add("careers", "The site has a careers section.", s.careersUrl);
  if (s.blogUrl) add("blog", "The site publishes articles or news.", s.blogUrl);
  add("services", s.services.length > 0 && `Service page headings include ${s.services.slice(0, 5).join("; ")}.`);
  add("pagespeed", s.pageSpeed && `Lighthouse mobile scores: performance ${s.pageSpeed.performance}, SEO ${s.pageSpeed.seo}, accessibility ${s.pageSpeed.accessibility}.`);
  return f;
}
