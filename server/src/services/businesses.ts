import type { Prisma } from "@prisma/client";
import { SOURCE_LABEL } from "@onesash/shared";
import type { Candidate, DataMode, OpportunityType, ServiceKey, SourceKey, CompanySize } from "@onesash/shared";
import { conflict, notFound } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { dedupeKey, domainOf, normaliseUrl, sha } from "../lib/text";
import { providers } from "../research/providers";
import { adapterFor, sourceOfUrl } from "../research/sources/adapters";
import { log } from "./activity";
import { recompute } from "./intelligence";

export interface NewBusiness {
  name: string; entityType: "ORGANISATION" | "PUBLIC_REQUEST"; website: string | null; industry: string | null; city: string | null; size: CompanySize; address?: string | null; phone?: string | null;
  source: SourceKey; sourceUrl: string; evidence: string; opportunityType: OpportunityType; classification: string; requestedService: ServiceKey | null;
  mentionsBudget: boolean; mentionsUrgency: boolean; publishedAt: Date | null; provenance: "LIVE" | "MANUAL";
}

export const keyFor = (b: { entityType: string; sourceUrl: string; name: string; city?: string | null; website?: string | null }) => (b.entityType === "PUBLIC_REQUEST" ? `u:${sha(b.sourceUrl)}` : dedupeKey(b));

export async function leadSource(tx: Prisma.TransactionClient, key: SourceKey) {
  return tx.leadSource.upsert({ where: { key }, update: {}, create: { key, name: SOURCE_LABEL[key], reliability: adapterFor(key)?.reliability ?? "MEDIUM" } });
}

/** Creates a business, or adds the discovery to the existing one when it is already known. */
export async function saveBusiness(input: NewBusiness, userId: string) {
  const key = keyFor(input);
  const website = input.website ? normaliseUrl(input.website).href : null;
  return prisma.$transaction(async (tx) => {
    const source = await leadSource(tx, input.source);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    const existing = await tx.business.findUnique({ where: { dedupeKey_isDemo: { dedupeKey: key, isDemo: false } } });
    const business = existing ?? (await tx.business.create({
      data: {
        dedupeKey: key, name: input.name, entityType: input.entityType, industry: input.industry, city: input.city, size: input.size, address: input.address, phone: input.phone, opportunityType: input.opportunityType,
        ...(website && { website: { create: { url: website, domain: domainOf(website) } } }),
      },
    }));
    const record = {
      sourceId: source.id, opportunityType: input.opportunityType, evidenceText: input.evidence, classification: input.classification, requestedService: input.requestedService,
      mentionsBudget: input.mentionsBudget, mentionsUrgency: input.mentionsUrgency, reliability: source.reliability, provenance: input.provenance, publishedAt: input.publishedAt,
    };
    await tx.discoveryRecord.upsert({ where: { businessId_sourceUrl: { businessId: business.id, sourceUrl: input.sourceUrl } }, create: { businessId: business.id, sourceUrl: input.sourceUrl, ...record }, update: record });
    if (existing && input.opportunityType === "EXISTING_DEMAND") await tx.business.update({ where: { id: business.id }, data: { opportunityType: "EXISTING_DEMAND" } });
    await log(tx, { userId, businessId: business.id, action: existing ? "discovery.added" : "business.added", message: existing ? `New source recorded for ${business.name}` : `${business.name} added from ${source.name}` });
    await recompute(business.id, tx);
    return { id: business.id, created: !existing };
  }, { timeout: 20_000 });
}

export const saveCandidate = (c: Candidate, userId: string) => saveBusiness({
  ...c, size: "UNKNOWN", publishedAt: c.publishedAt ? new Date(c.publishedAt) : null, provenance: "LIVE",
}, userId);

/** Text typed by a person is checked for budget and urgency words with the same rules as search results. */
export function manualRecord(url: string, evidence: string) {
  const c = providers.opportunity.classify(evidence);
  return { source: sourceOfUrl(url), sourceUrl: normaliseUrl(url).href, classification: "Classified by a team member", mentionsBudget: c.mentionsBudget, mentionsUrgency: c.mentionsUrgency };
}

export interface BusinessFilters {
  mode: DataMode; q?: string; industry?: string; city?: string; service?: ServiceKey; band?: Prisma.EnumScoreBandFilter["equals"]; type?: OpportunityType; size?: CompanySize;
  source?: SourceKey; status?: Prisma.EnumPipelineStatusFilter["equals"]; researched?: "yes" | "no"; sort: "score" | "recent" | "name" | "confidence" | "value"; page: number; pageSize: number;
}
export function whereFor(f: Omit<BusinessFilters, "sort" | "page" | "pageSize">): Prisma.BusinessWhereInput {
  return {
    isDemo: f.mode === "demo",
    ...(f.q && { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { industry: { contains: f.q, mode: "insensitive" } }, { city: { contains: f.q, mode: "insensitive" } }, { website: { domain: { contains: f.q, mode: "insensitive" } } }, { discoveries: { some: { evidenceText: { contains: f.q, mode: "insensitive" } } } }] }),
    ...(f.industry && { industry: f.industry }), ...(f.city && { city: f.city }), ...(f.service && { primaryService: f.service }), ...(f.band && { band: f.band }),
    ...(f.type && { opportunityType: f.type }), ...(f.size && { size: f.size }), ...(f.source && { discoveries: { some: { source: { key: f.source } } } }),
    status: f.status ?? { not: "ARCHIVED" }, ...(f.researched && { lastResearchedAt: f.researched === "yes" ? { not: null } : null }),
  };
}

export async function getBusiness(id: string) {
  const b = await prisma.business.findUnique({ where: { id } });
  if (!b) throw notFound("Business");
  return b;
}
/** Demo records are fictional, so research and contact checks must never run against them. */
export async function getLiveBusiness(id: string) {
  const b = await prisma.business.findUnique({ where: { id }, include: { website: true, _count: { select: { competitors: true } } } });
  if (!b) throw notFound("Business");
  if (b.isDemo) throw conflict("Demo records are fictional, so live research is off for them.");
  return b;
}
