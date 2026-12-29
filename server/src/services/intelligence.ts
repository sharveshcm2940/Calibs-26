import type { Prisma } from "@prisma/client";
import type { Provenance, WebsiteSnapshot } from "@onesash/shared";
import { prisma, type Tx } from "../lib/prisma";
import { scoreOpportunity } from "../research/analysis/scoring";
import { relevanceOf } from "../research/analysis/relevance";
import { observedFacts, type FindingDraft } from "../research/analysis/rules";
import { providers } from "../research/providers";
import { slug } from "../lib/text";

export const asSnapshot = (j: Prisma.JsonValue | null | undefined) => (j ?? null) as unknown as WebsiteSnapshot | null;
const json = (v: unknown) => v as Prisma.InputJsonValue;

/** Replaces the facts and findings from an earlier run while keeping people's validation decisions. */
export async function storeResearch(tx: Tx, businessId: string, snapshot: WebsiteSnapshot, drafts: FindingDraft[], provenance: Provenance, fetchedAt: Date) {
  const items = [...observedFacts(snapshot).map((f) => ({ ...f, kind: "OBSERVED_FACT" as const })), ...drafts.flatMap((d) => d.evidence.map((e) => ({ ...e, kind: "OBSERVED_FACT" as const })))];
  const ids = new Map<string, string>();
  for (const e of items) {
    const data = { kind: e.kind, statement: e.statement, sourceUrl: e.url, provenance, collectedAt: fetchedAt };
    const row = await tx.evidence.upsert({ where: { businessId_key: { businessId, key: e.key } }, create: { businessId, key: e.key, ...data }, update: data });
    ids.set(e.key, row.id);
  }
  await tx.evidence.deleteMany({ where: { businessId, key: { notIn: [...ids.keys()] }, OR: [{ key: { startsWith: "site:" } }, { key: { startsWith: "rule:" } }] } });
  for (const { evidence, ruleKey, ...d } of drafts) {
    const link = evidence.map((e) => ({ id: ids.get(e.key)! }));
    const data = { ...d, provenance, kind: providers.research.kind };
    await tx.painPoint.upsert({
      where: { businessId_ruleKey: { businessId, ruleKey } },
      create: { businessId, ruleKey, ...data, evidence: { connect: link } }, update: { ...data, evidence: { set: link } },
    });
  }
  await tx.painPoint.deleteMany({ where: { businessId, ruleKey: { notIn: drafts.map((d) => d.ruleKey) } } });
  const known = await tx.decisionMaker.findMany({ where: { businessId }, select: { nameKey: true } });
  for (const p of snapshot.people) {
    const nameKey = slug(p.name);
    if (known.some((k) => k.nameKey === nameKey)) continue;
    known.push({ nameKey });
    await tx.decisionMaker.create({ data: { businessId, nameKey, fullName: p.name, designation: p.role, sourceUrl: p.url, provenance, isConfirmed: false } });
  }
}

/** Recalculates the recommendation and score from stored evidence. Safe to call after any change. */
export async function recompute(businessId: string, outer?: Tx, now = new Date()) {
  const run = async (tx: Tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Business" WHERE id = ${businessId}::uuid FOR UPDATE`;
    const b = await tx.business.findUniqueOrThrow({
      where: { id: businessId },
      include: { website: true, discoveries: { orderBy: { discoveredAt: "desc" } }, painPoints: true, decisionMakers: { include: { contacts: true } }, _count: { select: { competitorAnalyses: true } }, scores: { orderBy: { createdAt: "desc" }, take: 1, include: { components: true } } },
    });
    const stated = b.discoveries.flatMap((d) => (d.opportunityType === "EXISTING_DEMAND" && d.requestedService ? [{ service: d.requestedService, text: d.evidenceText }] : []));
    const base = { name: b.name, findings: b.painPoints, stated };
    const first = await providers.solution.match({ ...base, hasRelevantContact: false });
    const hasRelevantContact = !!first && b.decisionMakers.some((d) => d.isConfirmed && relevanceOf(d.designation, first.primaryService).level === "HIGH");
    const match = first && hasRelevantContact ? await providers.solution.match({ ...base, hasRelevantContact }) : first;
    const provenance = b.isDemo ? "DEMO" : providers.solution.provenance ?? b.website?.provenance ?? "MANUAL";
    if (match) {
      const data = { ...match, additionalServices: json(match.additionalServices), serviceWeights: json(match.serviceWeights), provider: providers.solution.name, kind: providers.solution.kind, provenance } as const;
      await tx.solutionRecommendation.upsert({ where: { businessId }, create: { businessId, ...data }, update: data });
    } else await tx.solutionRecommendation.deleteMany({ where: { businessId } });

    const snap = asSnapshot(b.website?.snapshot);
    const score = scoreOpportunity({
      size: b.size, estimatedValue: b.estimatedValue, primaryService: match?.primaryService ?? null, findings: b.painPoints, discoveries: b.discoveries, now,
      decisionMakers: b.decisionMakers.map((d) => ({ designation: d.designation, isConfirmed: d.isConfirmed, contactable: d.contacts.some((c) => c.status === "DOMAIN_ACCEPTS_MAIL" || c.status === "CONFIRMED") })),
      website: snap && { read: true, hasStore: !!snap.storeUrl, hasCareers: !!snap.careersUrl, clientRendered: snap.clientRendered },
      hasComparison: b._count.competitorAnalyses > 0,
    });
    const { components, ...rest } = score;
    const last = b.scores[0];
    const same = last && last.researchConfidence === score.researchConfidence && last.buyingPotential === score.buyingPotential && components.every((c) => {
      const o = last.components.find((x) => x.key === c.key);
      return o?.points === c.points && o.reasons.join("|") === c.reasons.join("|");
    });
    if (!same) await tx.opportunityScore.create({ data: { businessId, ...rest, createdAt: now, components: { create: components } } });
    await tx.business.update({ where: { id: businessId }, data: { score: score.total, band: score.band, buyingPotential: score.buyingPotential, researchConfidence: score.researchConfidence, primaryService: match?.primaryService ?? null } });
  };
  return outer ? run(outer) : prisma.$transaction(run, { timeout: 20_000 });
}
