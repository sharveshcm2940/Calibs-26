import { randomUUID } from "node:crypto";
import type { Prisma, ResearchJob } from "@prisma/client";
import type { Candidate, DiscoveryQuery, DiscoveryResult, SourceKey } from "@onesash/shared";
import { env } from "../config/env";
import { PermanentError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import type { Subject } from "../research/analysis/comparison";
import { providers } from "../research/providers";
import { adapterFor } from "../research/sources/adapters";
import { checkEmail } from "../research/verification/email";
import { log } from "../services/activity";
import { keyFor } from "../services/businesses";
import { asSnapshot, recompute, storeResearch } from "../services/intelligence";

const json = (v: unknown) => v as Prisma.InputJsonValue;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const fresh = (at: Date | null | undefined) => !!at && Date.now() - at.getTime() < env.RESEARCH_CACHE_HOURS * 3_600_000;

async function discovery(job: ResearchJob) {
  const q = job.payload as unknown as DiscoveryQuery;
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  const failures: unknown[] = [];
  const sources: DiscoveryResult["sources"] = [];
  await Promise.all(q.sources.map(async (key: SourceKey) => {
    try {
      const adapter = adapterFor(key);
      if (!adapter?.search || !adapter.configured) throw new PermanentError(`${adapter?.name ?? key} is not connected.`);
      let count = 0;
      for (const c of await adapter.search(q)) {
        if (q.intent === "EXPRESSED" && c.opportunityType !== "EXISTING_DEMAND") continue;
        const k = keyFor(c);
        if (seen.has(k)) continue;
        seen.add(k);
        candidates.push({ id: randomUUID(), ...c });
        count++;
      }
      sources.push({ key, status: "OK", count, message: null });
    } catch (e) {
      failures.push(e);
      sources.push({ key, status: "FAILED", count: 0, message: (e as Error).message });
    }
  }));
  if (failures.length === q.sources.length) {
    const message = failures.map((e) => (e as Error).message).join(" ");
    throw failures.every((e) => e instanceof PermanentError) ? new PermanentError(message) : new Error(message);
  }
  const failed = sources.filter((s) => s.status === "FAILED").length;
  return { candidates, sources, summary: `${plural(candidates.length, "result")}${failed ? `, ${plural(failed, "source")} failed` : ""}` };
}

async function businessResearch(job: ResearchJob) {
  const businessId = job.businessId!;
  const site = await prisma.businessWebsite.findUnique({ where: { businessId }, include: { business: true } });
  if (!site) throw new PermanentError("This business has no website to read.");
  const { force } = job.payload as { force?: boolean };
  const cached = !force && fresh(site.fetchedAt) ? asSnapshot(site.snapshot) : null;
  let snapshot = cached;
  if (!snapshot) {
    try {
      snapshot = await providers.research.collect(site.url);
    } catch (e) {
      await prisma.businessWebsite.update({ where: { businessId }, data: { fetchError: (e as Error).message } });
      throw e;
    }
  }
  const provenance = cached ? "CACHED" : "LIVE";
  const fetchedAt = cached ? site.fetchedAt! : new Date();
  const drafts = await providers.research.findProblems({ industry: site.business.industry, snapshot });
  const summary = `${plural(snapshot.pages.length, "page")} read, ${plural(drafts.length, "finding")}`;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Business" WHERE id = ${businessId}::uuid FOR UPDATE`;
    await tx.businessWebsite.update({ where: { businessId }, data: { snapshot: json(snapshot), provenance, fetchedAt, fetchError: null } });
    await storeResearch(tx, businessId, snapshot, drafts, provenance, fetchedAt);
    const report = { provider: providers.research.name, provenance, summary: `${summary}.`, limitations: snapshot.limitations } as const;
    await tx.researchReport.upsert({ where: { jobId: job.id }, create: { businessId, jobId: job.id, ...report }, update: report });
    await tx.business.update({ where: { id: businessId }, data: { lastResearchedAt: new Date(), ...(site.business.summary ? {} : { summary: snapshot.description }) } });
    await recompute(businessId, tx);
    await log(tx, { userId: job.userId, businessId, action: "research.completed", message: `Research completed: ${summary}` });
  }, { timeout: 30_000 });
  return { summary };
}

async function competitorAnalysis(job: ResearchJob) {
  const businessId = job.businessId!;
  const b = await prisma.business.findUniqueOrThrow({ where: { id: businessId }, include: { website: true, competitors: { orderBy: { createdAt: "asc" } } } });
  if (!b.website) throw new PermanentError("Add the prospect's website before comparing it.");
  if (!b.competitors.length) throw new PermanentError("Add at least one competitor first.");
  const { force } = job.payload as { force?: boolean };
  let anyLive = false;
  const read = async (s: { id: string; url: string; snapshot: Prisma.JsonValue; fetchedAt: Date | null }, save: (d: { snapshot?: Prisma.InputJsonValue; provenance?: "LIVE"; fetchedAt?: Date; fetchError: string | null }) => Promise<unknown>) => {
    if (!force && s.snapshot && fresh(s.fetchedAt)) return { snapshot: asSnapshot(s.snapshot), error: null };
    try {
      const snapshot = await providers.research.collect(s.url);
      anyLive = true;
      await save({ snapshot: json(snapshot), provenance: "LIVE", fetchedAt: new Date(), fetchError: null });
      return { snapshot, error: null };
    } catch (e) {
      const error = (e as Error).message;
      await save({ fetchError: error });
      return { snapshot: null, error };
    }
  };
  // A fresh read is used for the comparison only. Business research owns the stored snapshot and its findings.
  const mine = await read(b.website, async () => {});
  if (!mine.snapshot) throw new Error(`The prospect's website could not be read: ${mine.error}`);
  const subjects: Subject[] = [{ id: b.id, name: b.name, url: b.website.url, isProspect: true, ...mine }];
  for (const c of b.competitors) subjects.push({ id: c.id, name: c.name, url: c.url, isProspect: false, ...(await read(c, (data) => prisma.competitor.update({ where: { id: c.id }, data }))) });
  if (subjects.every((s) => s.isProspect || !s.snapshot)) throw new Error(`No competitor website could be read. ${subjects.at(-1)!.error}`);
  const result = await providers.competitor.compare(subjects);
  const gaps = result.assessments.filter((a) => a.type === "GAP").length;
  const summary = `${plural(subjects.length - 1, "competitor")} compared, ${plural(gaps, "gap")} found`;
  await prisma.$transaction(async (tx) => {
    await tx.competitorAnalysis.create({ data: { businessId, provider: providers.competitor.name, provenance: anyLive ? "LIVE" : "CACHED", result: json(result) } });
    await recompute(businessId, tx);
    await log(tx, { userId: job.userId, businessId, action: "competitors.analysed", message: `Competitor analysis completed: ${summary}` });
  }, { timeout: 20_000 });
  return { summary };
}

async function contactVerification(job: ResearchJob) {
  const { contactId } = job.payload as { contactId: string };
  const contact = await prisma.contactVerification.findUnique({ where: { id: contactId } });
  if (!contact) throw new PermanentError("The address was removed before it could be checked.");
  const r = await checkEmail(contact.email);
  // A person's confirmation is stronger than DNS, so it is kept unless DNS disproves the domain.
  const status = contact.status === "CONFIRMED" && r.status === "DOMAIN_ACCEPTS_MAIL" ? "CONFIRMED" : r.status;
  await prisma.contactVerification.update({ where: { id: contactId }, data: { ...r, status, checkedAt: new Date() } });
  await recompute(job.businessId!);
  return { summary: r.detail };
}

const handlers = { DISCOVERY: discovery, BUSINESS_RESEARCH: businessResearch, COMPETITOR_ANALYSIS: competitorAnalysis, CONTACT_VERIFICATION: contactVerification };
export const runJob = (job: ResearchJob): Promise<{ summary: string }> => handlers[job.type](job);
