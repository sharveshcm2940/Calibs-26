import type { Prisma } from "@prisma/client";
import type { RequestHandler } from "express";
import type { BusinessDetail, ComparisonResult } from "@onesash/shared";
import { z } from "zod";
import { conflict, notFound } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { dedupeKey, domainOf } from "../lib/text";
import { body, query } from "../middleware/http";
import { enqueue } from "../jobs/queue";
import { log } from "../services/activity";
import { getBusiness, getLiveBusiness, leadSource, manualRecord, saveBusiness, whereFor, type BusinessFilters } from "../services/businesses";
import { asSnapshot, recompute } from "../services/intelligence";
import * as dto from "../services/serialize";
import * as s from "./schemas";

const ORDER: Record<BusinessFilters["sort"], Prisma.BusinessOrderByWithRelationInput[]> = {
  score: [{ score: "desc" }, { createdAt: "desc" }], recent: [{ createdAt: "desc" }], name: [{ name: "asc" }], confidence: [{ researchConfidence: "desc" }, { score: "desc" }], value: [{ estimatedValue: { sort: "desc", nulls: "last" } }, { score: "desc" }],
};

export const list: RequestHandler = async (req, res) => {
  const f = query(req, s.listQuery);
  const where = whereFor(f);
  const [items, total] = await Promise.all([
    prisma.business.findMany({ where, include: dto.rowInclude, orderBy: [...ORDER[f.sort], { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.business.count({ where }),
  ]);
  res.json({ items: items.map(dto.toRow), total, page: f.page, pageSize: f.pageSize });
};

export const facets: RequestHandler = async (req, res) => {
  const { mode } = query(req, z.object({ mode: s.mode }));
  const isDemo = mode === "demo";
  const [industries, cities] = await Promise.all([
    prisma.business.findMany({ where: { isDemo, industry: { not: null } }, distinct: ["industry"], select: { industry: true }, orderBy: { industry: "asc" } }),
    prisma.business.findMany({ where: { isDemo, city: { not: null } }, distinct: ["city"], select: { city: true }, orderBy: { city: "asc" }, take: 300 }),
  ]);
  res.json({ industries: industries.map((i) => i.industry), cities: cities.map((c) => c.city) });
};

export const create: RequestHandler = async (req, res) => {
  const { sourceUrl, evidence, ...b } = body(req, s.newBusiness);
  const result = await saveBusiness({ ...b, evidence, ...manualRecord(sourceUrl, evidence), entityType: "ORGANISATION", publishedAt: null, provenance: "MANUAL" }, req.user!.id);
  res.status(result.created ? 201 : 200).json(result);
};

export const detail: RequestHandler = async (req, res) => {
  const b = await prisma.business.findUnique({
    where: { id: s.id.parse(req.params.id) },
    include: {
      website: true, discoveries: { orderBy: { discoveredAt: "desc" }, include: { source: true } }, painPoints: { include: { evidence: true } }, evidence: { orderBy: { collectedAt: "desc" } },
      decisionMakers: { include: dto.dmInclude, orderBy: [{ isConfirmed: "desc" }, { createdAt: "asc" }] }, competitors: { orderBy: { createdAt: "asc" } }, competitorAnalyses: { orderBy: { createdAt: "desc" }, take: 1 },
      recommendations: true, scores: { orderBy: { createdAt: "desc" }, take: 20, include: { components: true } }, reports: { orderBy: { createdAt: "desc" }, take: 10 }, jobs: { orderBy: { createdAt: "desc" }, take: 20, include: dto.jobInclude },
      activities: { orderBy: { createdAt: "desc" }, take: 30, include: dto.activityInclude },
    },
  });
  if (!b) throw notFound("Business");
  const rank = { HIGH: 3, MEDIUM: 2, LOW: 1 };
  const score = b.scores[0];
  const cmp = b.competitorAnalyses[0];
  const w = b.website;
  const out: BusinessDetail = {
    ...dto.toRow(b), country: b.country, summary: b.summary, phone: b.phone, address: b.address, estimatedValueNote: b.estimatedValueNote,
    website: w && { url: w.url, domain: w.domain, provenance: dto.aged(w.provenance, w.fetchedAt), fetchedAt: w.fetchedAt?.toISOString() ?? null, fetchError: w.fetchError, snapshot: asSnapshot(w.snapshot) },
    discoveries: b.discoveries.map(dto.toDiscovery), evidence: b.evidence.map(dto.toEvidence), decisionMakers: b.decisionMakers.map(dto.toDecisionMaker),
    findings: b.painPoints.map(dto.toFinding).sort((x, y) => rank[y.severity] * rank[y.confidence] - rank[x.severity] * rank[x.confidence]),
    competitors: b.competitors.map((c) => ({ id: c.id, name: c.name, url: c.url, domain: c.domain, basis: c.basis, provenance: dto.aged(c.provenance, c.fetchedAt), fetchedAt: c.fetchedAt?.toISOString() ?? null, fetchError: c.fetchError })),
    comparison: cmp ? { id: cmp.id, provider: cmp.provider, provenance: dto.aged(cmp.provenance, cmp.createdAt), createdAt: cmp.createdAt.toISOString(), result: cmp.result as unknown as ComparisonResult } : null,
    recommendation: b.recommendations[0] ? dto.toRecommendation(b.recommendations[0]) : null,
    scoreDetail: score ? { total: score.total, band: score.band, buyingPotential: score.buyingPotential, buyingPotentialReason: score.buyingPotentialReason, researchConfidence: score.researchConfidence, researchConfidenceReasons: score.researchConfidenceReasons, engineVersion: score.engineVersion, createdAt: score.createdAt.toISOString(), components: score.components as never } : null,
    reports: b.reports.map((r) => ({ id: r.id, provider: r.provider, provenance: dto.aged(r.provenance, r.createdAt), summary: r.summary, limitations: r.limitations, createdAt: r.createdAt.toISOString() })),
    scoreHistory: b.scores.map((x) => ({ total: x.total, createdAt: x.createdAt.toISOString() })).reverse(), jobs: b.jobs.map(dto.toJob), activity: b.activities.map(dto.toActivity),
  };
  res.json(out);
};

export const update: RequestHandler = async (req, res) => {
  const { website, ...input } = body(req, s.editBusiness);
  const b = await prisma.business.findUnique({ where: { id: s.id.parse(req.params.id) }, include: { website: true } });
  if (!b) throw notFound("Business");
  await prisma.$transaction(async (tx) => {
    let key = b.dedupeKey;
    const nextSite = website === undefined ? (b.website?.url ?? null) : website;
    if (b.entityType === "ORGANISATION" || nextSite) key = dedupeKey({ name: input.name ?? b.name, city: input.city === undefined ? b.city : input.city, website: nextSite });
    if (key !== b.dedupeKey && (await tx.business.findUnique({ where: { dedupeKey_isDemo: { dedupeKey: key, isDemo: b.isDemo } } }))) throw conflict("Another record already uses this website or name and city.");
    await tx.business.update({ where: { id: b.id }, data: { ...input, dedupeKey: key, ...(nextSite && { entityType: "ORGANISATION" }) } });
    if (website !== undefined && website !== (b.website?.url ?? null)) {
      // Findings belong to the old site, so they are removed with it.
      await tx.businessWebsite.deleteMany({ where: { businessId: b.id } });
      await tx.painPoint.deleteMany({ where: { businessId: b.id } });
      await tx.evidence.deleteMany({ where: { businessId: b.id } });
      await tx.competitorAnalysis.deleteMany({ where: { businessId: b.id } });
      await tx.business.update({ where: { id: b.id }, data: { lastResearchedAt: null } });
      if (website) await tx.businessWebsite.create({ data: { businessId: b.id, url: website, domain: domainOf(website) } });
    }
    await log(tx, { userId: req.user!.id, businessId: b.id, action: "business.updated", message: input.status && input.status !== b.status ? `Status changed to ${input.status.toLowerCase()}` : "Business details updated" });
    await recompute(b.id, tx);
  }, { timeout: 20_000 });
  res.status(204).end();
};

export const remove: RequestHandler = async (req, res) => {
  const b = await getBusiness(s.id.parse(req.params.id));
  await prisma.business.delete({ where: { id: b.id } });
  await log(prisma, { userId: req.user!.id, action: "business.deleted", message: `${b.name} deleted` });
  res.status(204).end();
};

export const addDiscovery: RequestHandler = async (req, res) => {
  const input = body(req, s.newDiscovery);
  const b = await getBusiness(s.id.parse(req.params.id));
  if (b.isDemo) throw conflict("Demo records can't take real sources.");
  const { source, ...record } = manualRecord(input.sourceUrl, input.evidence);
  const lead = await leadSource(prisma, source);
  const data = { ...record, sourceId: lead.id, evidenceText: input.evidence, opportunityType: input.opportunityType, requestedService: input.requestedService, reliability: lead.reliability, provenance: "MANUAL" as const };
  await prisma.discoveryRecord.upsert({ where: { businessId_sourceUrl: { businessId: b.id, sourceUrl: record.sourceUrl } }, create: { businessId: b.id, ...data }, update: data });
  if (input.opportunityType === "EXISTING_DEMAND") await prisma.business.update({ where: { id: b.id }, data: { opportunityType: "EXISTING_DEMAND" } });
  await log(prisma, { userId: req.user!.id, businessId: b.id, action: "discovery.added", message: "New source recorded" });
  await recompute(b.id);
  res.status(201).json({ ok: true });
};

const jobBody = z.object({ force: z.boolean().default(false) });
export const research: RequestHandler = async (req, res) => {
  const { force } = body(req, jobBody);
  const b = await getLiveBusiness(s.id.parse(req.params.id));
  if (!b.website) throw conflict("Add a website before starting research.");
  const job = await enqueue({ type: "BUSINESS_RESEARCH", title: `Research on ${b.name}`, userId: req.user!.id, businessId: b.id, payload: { force }, activeKey: `research:${b.id}` });
  res.status(202).json({ jobId: job.id });
};
export const compare: RequestHandler = async (req, res) => {
  const { force } = body(req, jobBody);
  const b = await getLiveBusiness(s.id.parse(req.params.id));
  if (!b.website) throw conflict("Add the prospect's website before comparing it.");
  if (!b._count.competitors) throw conflict("Add at least one competitor first.");
  const job = await enqueue({ type: "COMPETITOR_ANALYSIS", title: `Competitor analysis for ${b.name}`, userId: req.user!.id, businessId: b.id, payload: { force }, activeKey: `compare:${b.id}` });
  res.status(202).json({ jobId: job.id });
};
export const addCompetitor: RequestHandler = async (req, res) => {
  const input = body(req, z.object({ name: s.text(120, "Name"), url: s.url("Website"), basis: s.text(300, "Reason") }));
  const b = await getLiveBusiness(s.id.parse(req.params.id));
  if (b._count.competitors >= 4) throw conflict("Compare up to four competitors at a time.");
  const domain = domainOf(input.url);
  if (domain === b.website?.domain) throw conflict("That is the prospect's own website.");
  await prisma.competitor.create({ data: { businessId: b.id, ...input, domain } });
  res.status(201).json({ ok: true });
};
/** Suggests other saved businesses in the same industry and city. It does not claim that they compete. */
export const suggestCompetitors: RequestHandler = async (req, res) => {
  const b = await getBusiness(s.id.parse(req.params.id));
  if (b.isDemo || !b.industry) return void res.json([]);
  const taken = await prisma.competitor.findMany({ where: { businessId: b.id }, select: { domain: true } });
  const rows = await prisma.business.findMany({ where: { isDemo: false, id: { not: b.id }, industry: b.industry, ...(b.city && { city: b.city }), website: { is: { domain: { notIn: taken.map((t) => t.domain) } } } }, include: { website: true }, take: 5, orderBy: { researchConfidence: "desc" } });
  res.json(rows.map((r) => ({ name: r.name, url: r.website!.url, basis: `Saved here in the same industry${b.city ? " and city" : ""}` })));
};
export const removeCompetitor: RequestHandler = async (req, res) => {
  const c = await prisma.competitor.findUnique({ where: { id: s.id.parse(req.params.id) }, include: { business: true } });
  if (!c) throw notFound("Competitor");
  if (c.business.isDemo) throw conflict("Demo records can't be edited this way.");
  await prisma.$transaction([prisma.competitor.delete({ where: { id: c.id } }), prisma.competitorAnalysis.deleteMany({ where: { businessId: c.businessId } })]);
  await recompute(c.businessId);
  res.status(204).end();
};
