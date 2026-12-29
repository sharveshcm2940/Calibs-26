import type { Prisma } from "@prisma/client";
import type { RequestHandler } from "express";
import type { DiscoveryQuery, DiscoveryResult, SearchDto, SourceDto } from "@onesash/shared";
import { z } from "zod";
import { clearDemo, loadDemo } from "../demo/load";
import { enqueue } from "../jobs/queue";
import { badRequest, conflict, notFound } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { body, query } from "../middleware/http";
import { adapterFor, adapters } from "../research/sources/adapters";
import { keyFor, saveCandidate } from "../services/businesses";
import { activityInclude, jobInclude, toActivity, toJob } from "../services/serialize";
import * as s from "./schemas";

export const sources: RequestHandler = (_req, res) => {
  res.json(adapters.map((a): SourceDto => ({
    key: a.key, name: a.name, access: a.access, reliability: a.reliability, finds: a.finds, note: a.note, env: a.env, searchable: !!a.search && a.configured,
    state: a.configured ? "READY" : a.env.length ? "NEEDS_CREDENTIALS" : "MANUAL_ONLY",
  })));
};

export const startSearch: RequestHandler = async (req, res) => {
  const q = body(req, s.search);
  for (const key of q.sources) { const a = adapterFor(key); if (!a?.search || !a.configured) throw badRequest(`${a?.name ?? key} is not connected.`); }
  const title = q.text || [q.service && q.service.toLowerCase(), q.industry, q.keywords, q.problem, q.location].filter(Boolean).join(", ");
  const job = await enqueue({ type: "DISCOVERY", title: `Search: ${title}`, userId: req.user!.id, payload: q as unknown as Prisma.InputJsonValue });
  res.status(202).json({ jobId: job.id });
};

async function findSearch(raw: unknown) {
  const job = await prisma.researchJob.findUnique({ where: { id: s.id.parse(raw) }, include: jobInclude });
  if (!job || job.type !== "DISCOVERY") throw notFound("Search");
  return job;
}
export const getSearch: RequestHandler = async (req, res) => {
  const job = await findSearch(req.params.id);
  const result = job.result as unknown as DiscoveryResult | null;
  if (result) {
    const keys = result.candidates.map(keyFor);
    const saved = new Map((await prisma.business.findMany({ where: { isDemo: false, dedupeKey: { in: keys } }, select: { id: true, dedupeKey: true } })).map((b) => [b.dedupeKey, b.id]));
    result.candidates.forEach((c, i) => { c.savedBusinessId = saved.get(keys[i]!); });
  }
  res.json({ job: toJob(job), query: job.payload as unknown as DiscoveryQuery, result } satisfies SearchDto);
};
export const saveCandidates: RequestHandler = async (req, res) => {
  const { ids } = body(req, z.object({ ids: z.array(z.uuid()).min(1, "Choose at least one result.").max(100) }));
  const job = await findSearch(req.params.id);
  const chosen = (job.result as unknown as DiscoveryResult | null)?.candidates.filter((c) => ids.includes(c.id)) ?? [];
  if (!chosen.length) throw conflict("These results have expired. Run the search again.");
  const saved = [];
  for (const c of chosen) saved.push(await saveCandidate(c, req.user!.id));
  res.status(201).json({ saved });
};

export const jobs: RequestHandler = async (req, res) => {
  const f = query(req, s.jobQuery);
  const where = { isDemo: f.mode === "demo", ...(f.type && { type: f.type }), ...(f.status && { status: f.status }) } satisfies Prisma.ResearchJobWhereInput;
  const [rows, total] = await Promise.all([prisma.researchJob.findMany({ where, include: jobInclude, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }), prisma.researchJob.count({ where })]);
  res.json({ items: rows.map(toJob), total, page: f.page, pageSize: f.pageSize });
};
export const activeJobs: RequestHandler = async (_req, res) => { res.json({ count: await prisma.researchJob.count({ where: { isDemo: false, status: { in: ["QUEUED", "RUNNING"] } } }) }); };
export const cancelJob: RequestHandler = async (req, res) => {
  const { count } = await prisma.researchJob.updateMany({ where: { id: s.id.parse(req.params.id), status: "QUEUED" }, data: { status: "CANCELLED", activeKey: null, finishedAt: new Date() } });
  if (!count) throw conflict("Only queued work can be cancelled.");
  res.status(204).end();
};
export const retryJob: RequestHandler = async (req, res) => {
  const j = await prisma.researchJob.findUnique({ where: { id: s.id.parse(req.params.id) } });
  if (!j || j.isDemo) throw notFound("Job");
  if (j.status !== "FAILED" && j.status !== "CANCELLED") throw conflict("Only failed or cancelled work can be run again.");
  const prefix = { DISCOVERY: null, BUSINESS_RESEARCH: "research", COMPETITOR_ANALYSIS: "compare", CONTACT_VERIFICATION: "contact" }[j.type];
  const target = j.type === "CONTACT_VERIFICATION" ? (j.payload as { contactId: string }).contactId : j.businessId;
  const job = await enqueue({ type: j.type, title: j.title, userId: req.user!.id, businessId: j.businessId ?? undefined, payload: j.payload as Prisma.InputJsonValue, activeKey: prefix ? `${prefix}:${target}` : undefined });
  res.status(202).json({ jobId: job.id });
};

export const activity: RequestHandler = async (req, res) => {
  const f = query(req, z.object({ mode: s.mode, ...s.page }));
  const where: Prisma.ActivityLogWhereInput = f.mode === "demo" ? { business: { isDemo: true } } : { OR: [{ businessId: null }, { business: { isDemo: false } }] };
  const [rows, total] = await Promise.all([prisma.activityLog.findMany({ where, include: activityInclude, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }), prisma.activityLog.count({ where })]);
  res.json({ items: rows.map(toActivity), total, page: f.page, pageSize: f.pageSize });
};

export const notifications: RequestHandler = async (req, res) => {
  const userId = req.user!.id;
  const [items, unread] = await Promise.all([prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }), prisma.notification.count({ where: { userId, readAt: null } })]);
  res.json({ items, unread });
};
export const readNotifications: RequestHandler = async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.id, readAt: null }, data: { readAt: new Date() } });
  res.status(204).end();
};

export const demoStatus: RequestHandler = async (_req, res) => { res.json({ count: await prisma.business.count({ where: { isDemo: true } }) }); };
export const demoLoad: RequestHandler = async (_req, res) => { await loadDemo(); res.status(201).json({ ok: true }); };
export const demoClear: RequestHandler = async (_req, res) => { await clearDemo(); res.status(204).end(); };
