import type { Prisma } from "@prisma/client";
import type * as S from "@onesash/shared";
import { env } from "../config/env";
import { relevanceOf } from "../research/analysis/relevance";

const iso = (d: Date) => d.toISOString();
const isoN = (d: Date | null) => d?.toISOString() ?? null;
/** Live results older than the cache window are shown as cached. */
export const aged = (p: S.Provenance, at: Date | null): S.Provenance => (p === "LIVE" && at && Date.now() - at.getTime() > env.RESEARCH_CACHE_HOURS * 3_600_000 ? "CACHED" : p);

export const rowInclude = {
  website: { select: { domain: true } },
  discoveries: { orderBy: { discoveredAt: "desc" }, take: 1, include: { source: true } },
  scores: { orderBy: { createdAt: "desc" }, take: 1, include: { components: true } },
} satisfies Prisma.BusinessInclude;
type Row = Prisma.BusinessGetPayload<{ include: typeof rowInclude }>;

export function toRow(b: Row): S.BusinessRow {
  const d = b.discoveries[0];
  return {
    id: b.id, name: b.name, entityType: b.entityType, industry: b.industry, city: b.city, size: b.size, status: b.status, opportunityType: b.opportunityType, score: b.score, band: b.band,
    components: (b.scores[0]?.components ?? []).map((c) => ({ key: c.key, points: c.points, maxPoints: c.maxPoints })),
    buyingPotential: b.buyingPotential, researchConfidence: b.researchConfidence, primaryService: b.primaryService, estimatedValue: b.estimatedValue, domain: b.website?.domain ?? null,
    lastResearchedAt: isoN(b.lastResearchedAt), createdAt: iso(b.createdAt), isDemo: b.isDemo,
    source: d ? { key: d.source.key, url: d.sourceUrl, reliability: d.reliability, provenance: aged(d.provenance, d.discoveredAt), discoveredAt: iso(d.discoveredAt), evidence: d.evidenceText } : null,
  };
}

export const jobInclude = { business: { select: { id: true, name: true } }, user: { select: { name: true } } } satisfies Prisma.ResearchJobInclude;
export function toJob(j: Prisma.ResearchJobGetPayload<{ include: typeof jobInclude }>): S.JobDto {
  const r = j.result as { summary?: string; candidates?: unknown[] } | null;
  return {
    id: j.id, type: j.type, status: j.status, title: j.title, error: j.error, attempts: j.attempts, maxAttempts: j.maxAttempts, isDemo: j.isDemo, business: j.business, requestedBy: j.user?.name ?? null,
    createdAt: iso(j.createdAt), startedAt: isoN(j.startedAt), finishedAt: isoN(j.finishedAt), resultSummary: r?.summary ?? (r?.candidates ? `${r.candidates.length} result${r.candidates.length === 1 ? "" : "s"}` : null),
  };
}

export const toEvidence = (e: Prisma.EvidenceGetPayload<object>): S.EvidenceDto => ({ id: e.id, key: e.key, kind: e.kind, statement: e.statement, sourceUrl: e.sourceUrl, provenance: aged(e.provenance, e.collectedAt), collectedAt: iso(e.collectedAt) });
export const findingInclude = { evidence: true, business: { select: { id: true, name: true, industry: true, city: true } } } satisfies Prisma.PainPointInclude;
export const toFinding = (f: Prisma.PainPointGetPayload<{ include: { evidence: true } }> & { business?: S.FindingDto["business"] }): S.FindingDto => ({
  id: f.id, category: f.category, observation: f.observation, problem: f.problem, impact: f.impact, improvement: f.improvement, confidence: f.confidence, severity: f.severity, service: f.service, status: f.status,
  kind: f.kind, provenance: aged(f.provenance, f.evidence[0]?.collectedAt ?? f.updatedAt), evidence: f.evidence.map(toEvidence), business: f.business,
});
export const dmInclude = { contacts: { orderBy: { createdAt: "asc" } }, business: { select: { id: true, name: true, primaryService: true } } } satisfies Prisma.DecisionMakerInclude;
export const toDecisionMaker = (d: Prisma.DecisionMakerGetPayload<{ include: typeof dmInclude }>): S.DecisionMakerDto => ({
  id: d.id, fullName: d.fullName, designation: d.designation, profileUrl: d.profileUrl, background: d.background, interests: d.interests, announcements: d.announcements, sourceUrl: d.sourceUrl, isConfirmed: d.isConfirmed, provenance: aged(d.provenance, d.createdAt),
  contacts: d.contacts.map((c) => ({ id: c.id, email: c.email, sourceUrl: c.sourceUrl, status: c.status, mxHosts: c.mxHosts, detail: c.detail, checkedAt: isoN(c.checkedAt) })),
  relevance: relevanceOf(d.designation, d.business.primaryService), business: d.business,
});
export const toDiscovery = (d: Prisma.DiscoveryRecordGetPayload<{ include: { source: true } }>): S.DiscoveryDto => ({
  id: d.id, source: d.source.key, sourceUrl: d.sourceUrl, opportunityType: d.opportunityType, evidenceText: d.evidenceText, classification: d.classification, requestedService: d.requestedService,
  mentionsBudget: d.mentionsBudget, mentionsUrgency: d.mentionsUrgency, reliability: d.reliability, provenance: aged(d.provenance, d.discoveredAt), publishedAt: isoN(d.publishedAt), discoveredAt: iso(d.discoveredAt),
});
export const toRecommendation = (r: Prisma.SolutionRecommendationGetPayload<object>): S.RecommendationDto => ({
  provider: r.provider, kind: r.kind, provenance: aged(r.provenance, r.updatedAt), primaryService: r.primaryService, problem: r.problem, problemConfidence: r.problemConfidence, whyItFits: r.whyItFits,
  additionalServices: r.additionalServices as unknown as S.RecommendationDto["additionalServices"], relevantRole: r.relevantRole, roleReason: r.roleReason, outreachAngle: r.outreachAngle, nextAction: r.nextAction,
  serviceWeights: r.serviceWeights as S.RecommendationDto["serviceWeights"], updatedAt: iso(r.updatedAt),
});
export const toUser = (u: Prisma.UserGetPayload<object>): S.UserDto => ({ id: u.id, email: u.email, name: u.name, role: u.role, isActive: u.isActive, createdAt: iso(u.createdAt) });
export const activityInclude = { user: { select: { name: true } }, business: { select: { id: true, name: true } } } satisfies Prisma.ActivityLogInclude;
export const toActivity = (a: Prisma.ActivityLogGetPayload<{ include: typeof activityInclude }>): S.ActivityDto => ({ id: a.id, message: a.message, createdAt: iso(a.createdAt), user: a.user?.name ?? null, business: a.business });
