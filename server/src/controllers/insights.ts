import { env } from "../config/env";
import { findContacts } from "../research/sources/adapters";
import type { Prisma } from "@prisma/client";
import type { RequestHandler } from "express";
import { BAND_LABEL, SCORE_BANDS, SERVICES, SERVICE_LABEL, type OverviewDto, type Slice } from "@onesash/shared";
import { z } from "zod";
import { conflict, notFound } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { slug } from "../lib/text";
import { enqueue } from "../jobs/queue";
import { body, query } from "../middleware/http";
import { log } from "../services/activity";
import { getBusiness } from "../services/businesses";
import { recompute } from "../services/intelligence";
import * as dto from "../services/serialize";
import * as s from "./schemas";

const contains = (q: string) => ({ contains: q, mode: "insensitive" as const });

export const overview: RequestHandler = async (_req, res) => {
  const where = { status: { not: "ARCHIVED" } } satisfies Prisma.BusinessWhereInput;
  const WEEKS = 12;
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const since = new Date(monday.getTime() - (WEEKS - 1) * 7 * 86_400_000);
  const [total, highPotential, researched, decisionMakers, value, industries, cities, services, bands, trendRows, recent, top, jobs] = await Promise.all([
    prisma.business.count({ where }), prisma.business.count({ where: { ...where, score: { gte: 70 } } }), prisma.business.count({ where: { ...where, lastResearchedAt: { not: null } } }),
    prisma.decisionMaker.count({ where: { isConfirmed: true, business: where } }), prisma.business.aggregate({ where, _sum: { estimatedValue: true }, _count: { estimatedValue: true } }),
    prisma.business.groupBy({ by: ["industry"], where, _count: true, orderBy: { _count: { industry: "desc" } } }), prisma.business.groupBy({ by: ["city"], where, _count: true, orderBy: { _count: { city: "desc" } } }),
    prisma.business.groupBy({ by: ["primaryService"], where, _count: true }), prisma.business.groupBy({ by: ["band"], where, _count: true }),
    prisma.business.findMany({ where: { ...where, createdAt: { gte: since } }, select: { createdAt: true, opportunityType: true } }),
    prisma.business.findMany({ where, include: dto.rowInclude, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.business.findMany({ where: { ...where, score: { gte: 50 }, status: { in: ["NEW", "REVIEWING", "READY"] } }, include: dto.rowInclude, orderBy: { score: "desc" }, take: 4 }),
    prisma.researchJob.findMany({ include: dto.jobInclude, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  const slices = (rows: { key: string | null; n: number }[], none: string): Slice[] => {
    const sorted = rows.map((r) => ({ key: r.key ?? "", label: r.key ?? none, count: r.n })).sort((a, b) => Number(!a.key) - Number(!b.key) || b.count - a.count);
    if (sorted.length <= 7) return sorted;
    return [...sorted.slice(0, 6), { key: "", label: "Other", count: sorted.slice(6).reduce((t, r) => t + r.count, 0) }];
  };
  const trend: OverviewDto["trend"] = Array.from({ length: WEEKS }, (_, i) => ({ week: new Date(since.getTime() + i * 7 * 86_400_000).toISOString(), EXISTING_DEMAND: 0, POTENTIAL_DEMAND: 0, GROWTH_SIGNAL: 0 }));
  for (const r of trendRows) { const w = trend[Math.floor((r.createdAt.getTime() - since.getTime()) / (7 * 86_400_000))]; if (w) w[r.opportunityType]++; }
  const out: OverviewDto = {
    metrics: { total, highPotential, researched, decisionMakers, clientValue: value._sum.estimatedValue ?? 0, valuedCount: value._count.estimatedValue },
    byIndustry: slices(industries.map((r) => ({ key: r.industry, n: r._count })), "Not set"), byCity: slices(cities.map((r) => ({ key: r.city, n: r._count })), "Not set"),
    byService: SERVICES.map((k) => ({ key: k, label: SERVICE_LABEL[k], count: services.find((r) => r.primaryService === k)?._count ?? 0 })),
    byBand: SCORE_BANDS.map((k) => ({ key: k, label: BAND_LABEL[k], count: bands.find((r) => r.band === k)?._count ?? 0 })),
    trend, recent: recent.map(dto.toRow), top: top.map(dto.toRow), jobs: jobs.map(dto.toJob),
  };
  res.json(out);
};

export const globalSearch: RequestHandler = async (req, res) => {
  const { q } = query(req, z.object({ q: z.string().trim().min(2).max(100) }));
  const [businesses, people] = await Promise.all([
    prisma.business.findMany({ where: { OR: [{ name: contains(q) }, { industry: contains(q) }, { city: contains(q) }, { website: { domain: contains(q) } }] }, orderBy: { score: "desc" }, take: 6, select: { id: true, name: true, industry: true, city: true, score: true } }),
    prisma.decisionMaker.findMany({ where: { OR: [{ fullName: contains(q) }, { designation: contains(q) }] }, take: 4, select: { id: true, fullName: true, designation: true, business: { select: { id: true, name: true } } } }),
  ]);
  res.json({ businesses, people });
};

export const findings: RequestHandler = async (req, res) => {
  const f = query(req, s.findingQuery);
  const where: Prisma.PainPointWhereInput = {
    business: { status: { not: "ARCHIVED" } }, ...(f.service && { service: f.service }), ...(f.confidence && { confidence: f.confidence }), ...(f.category && { category: f.category }), status: f.status ?? { not: "DISMISSED" },
    ...(f.q && { OR: [{ observation: contains(f.q) }, { problem: contains(f.q) }, { business: { name: contains(f.q) } }] }),
  };
  const [rows, total, categories] = await Promise.all([
    prisma.painPoint.findMany({ where, include: dto.findingInclude, orderBy: [{ severity: "desc" }, { confidence: "desc" }, { createdAt: "desc" }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.painPoint.count({ where }), prisma.painPoint.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
  ]);
  res.json({ items: rows.map(dto.toFinding), total, page: f.page, pageSize: f.pageSize, categories: categories.map((c) => c.category) });
};
export const setFindingStatus: RequestHandler = async (req, res) => {
  const { status } = body(req, z.object({ status: z.enum(["OPEN", "VALIDATED", "DISMISSED"]) }));
  const f = await prisma.painPoint.update({ where: { id: s.id.parse(req.params.id) }, data: { status } });
  await log(prisma, { userId: req.user!.id, businessId: f.businessId, action: "finding.reviewed", message: `${f.category} finding ${status === "OPEN" ? "reopened" : status.toLowerCase()}` });
  await recompute(f.businessId);
  res.status(204).end();
};

export const people: RequestHandler = async (req, res) => {
  const f = query(req, s.peopleQuery);
  const where: Prisma.DecisionMakerWhereInput = {
    business: { status: { not: "ARCHIVED" } }, ...(f.confirmed && { isConfirmed: f.confirmed === "yes" }),
    ...(f.q && { OR: [{ fullName: contains(f.q) }, { designation: contains(f.q) }, { business: { name: contains(f.q) } }] }),
  };
  const [rows, total] = await Promise.all([
    prisma.decisionMaker.findMany({ where, include: dto.dmInclude, orderBy: [{ business: { score: "desc" } }, { isConfirmed: "desc" }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.decisionMaker.count({ where }),
  ]);
  res.json({ items: rows.map(dto.toDecisionMaker), total, page: f.page, pageSize: f.pageSize });
};
export const addPerson: RequestHandler = async (req, res) => {
  const input = body(req, s.newPerson);
  const b = await getBusiness(s.id.parse(req.params.id));
  const nameKey = slug(input.fullName);
  if (await prisma.decisionMaker.findUnique({ where: { businessId_nameKey: { businessId: b.id, nameKey } } })) throw conflict("This person is already listed for the business.");
  await prisma.decisionMaker.create({ data: { ...input, nameKey, businessId: b.id, provenance: "MANUAL", isConfirmed: true } });
  await log(prisma, { userId: req.user!.id, businessId: b.id, action: "person.added", message: `${input.fullName} added as ${input.designation}` });
  await recompute(b.id);
  res.status(201).json({ ok: true });
};
/** Looks up senior contacts with Hunter. Everyone found still has to be confirmed by a person. */
export const findPeople: RequestHandler = async (req, res) => {
  if (!env.HUNTER_API_KEY) throw conflict("Hunter is not connected. Add HUNTER_API_KEY to use it.");
  const b = await prisma.business.findUnique({ where: { id: s.id.parse(req.params.id) }, include: { website: true } });
  if (!b) throw notFound("Business");
  if (!b.website) throw conflict("Add the company's website first.");
  const found = await findContacts(b.website.domain).catch((e: Error) => { throw conflict(e.message); });
  for (const p of found) {
    const { email, ...person } = p;
    const nameKey = slug(p.fullName);
    const d = await prisma.decisionMaker.upsert({ where: { businessId_nameKey: { businessId: b.id, nameKey } }, update: {}, create: { ...person, nameKey, businessId: b.id, provenance: "LIVE", isConfirmed: false } });
    if (await prisma.contactVerification.findUnique({ where: { decisionMakerId_email: { decisionMakerId: d.id, email } } })) continue;
    const c = await prisma.contactVerification.create({ data: { decisionMakerId: d.id, email, sourceUrl: p.sourceUrl } });
    await queueCheck(c, b.id, req.user!.id);
  }
  await log(prisma, { userId: req.user!.id, businessId: b.id, action: "people.searched", message: `Hunter returned ${found.length} published senior ${found.length === 1 ? "contact" : "contacts"}` });
  await recompute(b.id);
  res.json({ found: found.length });
};
export const editPerson: RequestHandler = async (req, res) => {
  const input = body(req, s.editPerson);
  const d = await prisma.decisionMaker.update({ where: { id: s.id.parse(req.params.id) }, data: { ...input, ...(input.fullName && { nameKey: slug(input.fullName) }) } });
  await recompute(d.businessId);
  res.status(204).end();
};
export const removePerson: RequestHandler = async (req, res) => {
  const d = await prisma.decisionMaker.delete({ where: { id: s.id.parse(req.params.id) } });
  await recompute(d.businessId);
  res.status(204).end();
};

async function livePerson(personId: string) {
  const d = await prisma.decisionMaker.findUnique({ where: { id: personId }, include: { business: true } });
  if (!d) throw notFound("Person");
  return d;
}
const queueCheck = (c: { id: string; email: string }, businessId: string, userId: string) => enqueue({ type: "CONTACT_VERIFICATION", title: `Contact check for ${c.email}`, userId, businessId, payload: { contactId: c.id }, activeKey: `contact:${c.id}` });

export const addContact: RequestHandler = async (req, res) => {
  const input = body(req, s.newContact);
  const d = await livePerson(s.id.parse(req.params.id));
  const c = await prisma.contactVerification.create({ data: { decisionMakerId: d.id, ...input } });
  await queueCheck(c, d.businessId, req.user!.id);
  res.status(201).json({ ok: true });
};
const contactWithPerson = async (raw: unknown) => {
  const c = await prisma.contactVerification.findUnique({ where: { id: s.id.parse(raw) } });
  if (!c) throw notFound("Contact");
  return { c, d: await livePerson(c.decisionMakerId) };
};
export const checkContact: RequestHandler = async (req, res) => {
  const { c, d } = await contactWithPerson(req.params.id);
  const job = await queueCheck(c, d.businessId, req.user!.id);
  res.status(202).json({ jobId: job.id });
};
export const confirmContact: RequestHandler = async (req, res) => {
  const { c, d } = await contactWithPerson(req.params.id);
  if (c.status !== "DOMAIN_ACCEPTS_MAIL") throw conflict("Run the domain check before confirming this address.");
  await prisma.contactVerification.update({ where: { id: c.id }, data: { status: "CONFIRMED", detail: `Confirmed by ${req.user!.name}`, checkedAt: new Date() } });
  await log(prisma, { userId: req.user!.id, businessId: d.businessId, action: "contact.confirmed", message: `Address for ${d.fullName} confirmed` });
  await recompute(d.businessId);
  res.status(204).end();
};
export const removeContact: RequestHandler = async (req, res) => {
  const { c, d } = await contactWithPerson(req.params.id);
  await prisma.contactVerification.delete({ where: { id: c.id } });
  await recompute(d.businessId);
  res.status(204).end();
};

export const recommendations: RequestHandler = async (req, res) => {
  const f = query(req, z.object({ service: s.service.optional(), q: z.string().trim().max(200).optional(), ...s.page }));
  const where: Prisma.SolutionRecommendationWhereInput = { business: { status: { not: "ARCHIVED" }, ...(f.q && { name: contains(f.q) }) }, ...(f.service && { primaryService: f.service }) };
  const [rows, total] = await Promise.all([
    prisma.solutionRecommendation.findMany({ where, include: { business: { include: dto.rowInclude } }, orderBy: [{ business: { score: "desc" } }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.solutionRecommendation.count({ where }),
  ]);
  res.json({ items: rows.map((r) => ({ business: dto.toRow(r.business), recommendation: dto.toRecommendation(r) })), total, page: f.page, pageSize: f.pageSize });
};

export const comparisons: RequestHandler = async (req, res) => {
  const f = query(req, z.object({ q: z.string().trim().max(200).optional(), ...s.page }));
  const where: Prisma.BusinessWhereInput = { status: { not: "ARCHIVED" }, website: { isNot: null }, ...(f.q && { name: contains(f.q) }) };
  const [rows, total] = await Promise.all([
    prisma.business.findMany({ where, include: { ...dto.rowInclude, _count: { select: { competitors: true } }, competitorAnalyses: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: [{ competitorAnalyses: { _count: "desc" } }, { score: "desc" }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.business.count({ where }),
  ]);
  res.json({ items: rows.map((b) => {
    const a = b.competitorAnalyses[0];
    const list = (a?.result as { assessments?: { type: string }[] } | undefined)?.assessments ?? [];
    return { business: dto.toRow(b), competitors: b._count.competitors, analysedAt: a?.createdAt.toISOString() ?? null, provenance: a ? dto.aged(a.provenance, a.createdAt) : null, gaps: list.filter((x) => x.type === "GAP").length, advantages: list.filter((x) => x.type === "ADVANTAGE").length };
  }), total, page: f.page, pageSize: f.pageSize });
};
