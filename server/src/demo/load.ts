import type { Prisma } from "@prisma/client";
import type { WebsiteSnapshot } from "@onesash/shared";
import { conflict } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { slug } from "../lib/text";
import { compareSubjects } from "../research/analysis/comparison";
import { detectFindings } from "../research/analysis/rules";
import { leadSource } from "../services/businesses";
import { recompute, storeResearch } from "../services/intelligence";
import { DEMO, type DemoBusiness } from "./data";

const DAY = 86_400_000;
const json = (v: unknown) => v as Prisma.InputJsonValue;

function snapshot(name: string, slugName: string, part: Partial<WebsiteSnapshot>): WebsiteSnapshot {
  const origin = `${part.https === false ? "http" : "https"}://${slugName}.example`;
  const abs = (u: string | null | undefined) => (u ? origin + u : null);
  const pages = ["/", "/contact", "/about", "/services"].map((p) => ({ url: origin + p, title: name, status: 200 }));
  return {
    requestedUrl: origin, finalUrl: `${origin}/`, https: true, statusCode: 200, responseMs: 640, htmlBytes: 48_000, title: `${name}, official site`, h1: [name], lang: "en", hasViewport: true, hasCanonical: false,
    hasStructuredData: false, hasOpenGraph: false, indexable: true, hasSitemap: false, imagesTotal: 8, imagesMissingAlt: 1, navLinks: 6, wordCount: 420, phoneLinks: 0, emails: [], whatsapp: false, chatWidget: null, siteSearch: false,
    technologies: [], services: [], linksChecked: 12, people: [], clientRendered: false, pageSpeed: null, limitations: ["Fictional website record used for demonstration"], ...part, pages,
    description: part.description === "Set" ? `${name} demo description` : (part.description ?? null),
    enquiryFormUrl: abs(part.enquiryFormUrl), bookingUrl: abs(part.bookingUrl), quoteUrl: abs(part.quoteUrl), portalUrl: abs(part.portalUrl), storeUrl: abs(part.storeUrl), catalogueUrl: abs(part.catalogueUrl), blogUrl: abs(part.blogUrl), careersUrl: abs(part.careersUrl),
    brokenLinks: (part.brokenLinks ?? []).map((b) => ({ ...b, url: origin + b.url })),
  };
}

async function loadOne(tx: Prisma.TransactionClient, d: DemoBusiness, now: number) {
  const at = new Date(now - d.daysAgo * DAY);
  const origin = `https://${d.slug}.example`;
  const snap = d.site ? snapshot(d.name, d.slug, d.site) : null;
  const source = await leadSource(tx, d.source);
  const b = await tx.business.create({
    data: {
      dedupeKey: `d:${d.slug}.example`, isDemo: true, name: d.name, industry: d.industry, city: d.city, country: "India", size: d.size, summary: d.summary, status: d.status ?? "NEW", opportunityType: d.type,
      estimatedValue: d.value, estimatedValueNote: d.value ? "Fictional estimate" : null, createdAt: at, lastResearchedAt: snap ? at : null,
      website: { create: { url: snap?.finalUrl ?? origin, domain: `${d.slug}.example`, provenance: "DEMO", snapshot: snap ? json(snap) : undefined, fetchedAt: snap ? at : null } },
      discoveries: { create: [
        { sourceId: source.id, sourceUrl: `https://source.example/${d.slug}`, opportunityType: d.type, evidenceText: d.evidence, classification: "Demo record", requestedService: d.service, mentionsBudget: !!d.budget, mentionsUrgency: !!d.urgent, reliability: source.reliability, provenance: "DEMO", publishedAt: at, discoveredAt: at },
        ...(d.growth ? [{ sourceId: (await leadSource(tx, "COMPANY_WEBSITE")).id, sourceUrl: `${origin}/news`, opportunityType: "GROWTH_SIGNAL" as const, evidenceText: d.growth, classification: "Demo record", reliability: "HIGH" as const, provenance: "DEMO" as const, discoveredAt: new Date(at.getTime() - 3_600_000) }] : []),
      ] },
      activities: { create: { action: "business.added", message: `${d.name} added from ${source.name}`, createdAt: at } },
    },
  });
  if (snap) {
    await storeResearch(tx, b.id, snap, detectFindings({ industry: d.industry, snapshot: snap }), "DEMO", at);
    if (d.validated) await tx.painPoint.updateMany({ where: { businessId: b.id, ruleKey: { in: d.validated } }, data: { status: "VALIDATED" } });
    await tx.researchReport.create({ data: { businessId: b.id, provider: "Demo dataset", provenance: "DEMO", summary: "Fictional research report.", limitations: snap.limitations, createdAt: at } });
    await tx.researchJob.create({ data: { type: "BUSINESS_RESEARCH", status: "SUCCEEDED", title: `Research on ${d.name}`, businessId: b.id, isDemo: true, payload: {}, result: { summary: "4 pages read" }, attempts: 1, createdAt: at, startedAt: at, finishedAt: new Date(at.getTime() + 21_000) } });
  }
  for (const p of d.people ?? []) {
    await tx.decisionMaker.create({ data: { businessId: b.id, fullName: p.name, nameKey: slug(p.name), designation: p.role, background: p.background, sourceUrl: `${origin}/about`, isConfirmed: !!p.confirmed, provenance: "DEMO",
      ...(p.email && { contacts: { create: { email: `${p.email}@${d.slug}.example`, sourceUrl: `${origin}/contact`, status: "DOMAIN_ACCEPTS_MAIL", syntaxValid: true, domainResolves: true, mxHosts: [`mail.${d.slug}.example`], detail: "Fictional check result", checkedAt: at } } }) } });
  }
  if (d.rivals && snap) {
    const subjects = [{ id: b.id, name: d.name, url: snap.finalUrl, isProspect: true, snapshot: snap, error: null as string | null }];
    for (const r of d.rivals) {
      const s = snapshot(r.name, r.slug, r.site);
      const c = await tx.competitor.create({ data: { businessId: b.id, name: r.name, url: s.finalUrl, domain: `${r.slug}.example`, basis: "Fictional competitor", snapshot: json(s), provenance: "DEMO", fetchedAt: at } });
      subjects.push({ id: c.id, name: r.name, url: s.finalUrl, isProspect: false, snapshot: s, error: null });
    }
    await tx.competitorAnalysis.create({ data: { businessId: b.id, provider: "Demo dataset", provenance: "DEMO", result: json(compareSubjects(subjects)), createdAt: at } });
  }
  await recompute(b.id, tx);
}

export async function clearDemo() {
  await prisma.$transaction([prisma.business.deleteMany({ where: { isDemo: true } }), prisma.researchJob.deleteMany({ where: { isDemo: true } })]);
}
/** Demo businesses pass through the same rules, matching and scoring as live ones. */
export async function loadDemo() {
  if (await prisma.business.count({ where: { isDemo: true } })) throw conflict("The demo workspace is already loaded.");
  const now = Date.now();
  await prisma.$transaction(async (tx) => { for (const d of DEMO) await loadOne(tx, d, now); }, { timeout: 60_000 });
}
