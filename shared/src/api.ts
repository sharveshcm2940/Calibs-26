import type * as C from "./constants";
import type { WebsiteSnapshot } from "./snapshot";

export type DataMode = "live" | "demo";
export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export interface UserDto { id: string; email: string; name: string; role: "ADMIN" | "MEMBER"; isActive: boolean; createdAt: string }

export interface BusinessRow {
  id: string; name: string; entityType: "ORGANISATION" | "PUBLIC_REQUEST"; industry: string | null; city: string | null; size: C.CompanySize;
  status: C.PipelineStatus; opportunityType: C.OpportunityType; score: number; band: C.ScoreBand;
  components: { key: string; points: number; maxPoints: number }[];
  buyingPotential: C.Level | null; researchConfidence: number; primaryService: C.ServiceKey | null;
  estimatedValue: number | null; domain: string | null; lastResearchedAt: string | null; createdAt: string; isDemo: boolean;
  source: { key: C.SourceKey; url: string; reliability: C.Reliability; provenance: C.Provenance; discoveredAt: string; evidence: string } | null;
}

export interface DiscoveryDto {
  id: string; source: C.SourceKey; sourceUrl: string; opportunityType: C.OpportunityType; evidenceText: string; classification: string;
  requestedService: C.ServiceKey | null; mentionsBudget: boolean; mentionsUrgency: boolean;
  reliability: C.Reliability; provenance: C.Provenance; publishedAt: string | null; discoveredAt: string;
}
export interface EvidenceDto { id: string; key: string; kind: C.EvidenceKind; statement: string; sourceUrl: string; provenance: C.Provenance; collectedAt: string }
export interface FindingDto {
  id: string; category: string; observation: string; problem: string; impact: string; improvement: string;
  confidence: C.Level; severity: C.Level; service: C.ServiceKey; status: C.FindingStatus; kind: C.EvidenceKind; provenance: C.Provenance;
  evidence: EvidenceDto[]; business?: { id: string; name: string; industry: string | null; city: string | null };
}
export interface ContactDto { id: string; email: string; sourceUrl: string; status: C.ContactStatus; mxHosts: string[]; detail: string | null; checkedAt: string | null }
export interface DecisionMakerDto {
  id: string; fullName: string; designation: string; profileUrl: string | null; background: string | null; interests: string | null; announcements: string | null;
  sourceUrl: string; isConfirmed: boolean; provenance: C.Provenance; contacts: ContactDto[];
  relevance: { level: C.Level; reason: string };
  business?: { id: string; name: string; primaryService: C.ServiceKey | null };
}
export type CellRating = "strong" | "partial" | "absent" | "unknown";
export interface ComparisonResult {
  subjects: { id: string; name: string; url: string; isProspect: boolean; error: string | null }[];
  criteria: { key: string; label: string; cells: { subjectId: string; rating: CellRating; observed: string }[] }[];
  assessments: { type: "ADVANTAGE" | "GAP"; title: string; detail: string; improvement: string | null; service: C.ServiceKey | null }[];
}
export interface CompetitorDto { id: string; name: string; url: string; domain: string; basis: string; provenance: C.Provenance; fetchedAt: string | null; fetchError: string | null }
export interface ComparisonDto { id: string; provenance: C.Provenance; provider: string; createdAt: string; result: ComparisonResult }
export interface RecommendationDto {
  provider: string; kind: C.EvidenceKind; provenance: C.Provenance; primaryService: C.ServiceKey; problem: string; problemConfidence: C.Level; whyItFits: string;
  additionalServices: { service: C.ServiceKey; reason: string }[]; relevantRole: string; roleReason: string; outreachAngle: string; nextAction: string;
  serviceWeights: Partial<Record<C.ServiceKey, number>>; updatedAt: string;
}
export interface ScoreDto {
  total: number; band: C.ScoreBand; buyingPotential: C.Level | null; buyingPotentialReason: string; researchConfidence: number; researchConfidenceReasons: string[];
  engineVersion: string; createdAt: string; components: { key: C.ScoreComponentKey; points: number; maxPoints: number; reasons: string[] }[];
}
export interface JobDto {
  id: string; type: C.JobType; status: C.JobStatus; title: string; error: string | null; attempts: number; maxAttempts: number; isDemo: boolean;
  business: { id: string; name: string } | null; requestedBy: string | null; createdAt: string; startedAt: string | null; finishedAt: string | null; resultSummary: string | null;
}
export interface BusinessDetail extends BusinessRow {
  country: string | null; summary: string | null; phone: string | null; address: string | null; estimatedValueNote: string | null;
  website: { url: string; domain: string; provenance: C.Provenance; fetchedAt: string | null; fetchError: string | null; snapshot: WebsiteSnapshot | null } | null;
  discoveries: DiscoveryDto[]; findings: FindingDto[]; evidence: EvidenceDto[]; decisionMakers: DecisionMakerDto[];
  competitors: CompetitorDto[]; comparison: ComparisonDto | null; recommendation: RecommendationDto | null; scoreDetail: ScoreDto | null;
  reports: { id: string; provider: string; provenance: C.Provenance; summary: string; limitations: string[]; createdAt: string }[];
  scoreHistory: { total: number; createdAt: string }[]; jobs: JobDto[]; activity: ActivityDto[];
}
export interface ActivityDto { id: string; message: string; createdAt: string; user: string | null; business: { id: string; name: string } | null }
export interface NotificationDto { id: string; title: string; body: string; link: string | null; isError: boolean; readAt: string | null; createdAt: string }

export interface SourceDto {
  key: C.SourceKey; name: string; access: string; reliability: C.Reliability;
  state: "READY" | "NEEDS_CREDENTIALS" | "MANUAL_ONLY"; note: string; env: string[]; searchable: boolean; finds: string;
}
export interface DiscoveryQuery {
  text: string; industry: string | null; location: string | null; service: C.ServiceKey | null; size: C.CompanySize | null;
  keywords: string | null; problem: string | null; intent: "EXPRESSED" | "ANY"; sources: C.SourceKey[];
}
export interface Candidate {
  id: string; source: C.SourceKey; sourceUrl: string; name: string; entityType: "ORGANISATION" | "PUBLIC_REQUEST"; website: string | null; industry: string | null; city: string | null;
  address: string | null; phone: string | null; evidence: string; opportunityType: C.OpportunityType; classification: string; requestedService: C.ServiceKey | null;
  mentionsBudget: boolean; mentionsUrgency: boolean; reliability: C.Reliability; publishedAt: string | null; savedBusinessId?: string;
}
export interface DiscoveryResult { candidates: Candidate[]; sources: { key: C.SourceKey; status: "OK" | "FAILED"; count: number; message: string | null }[] }
export interface SearchDto { job: JobDto; query: DiscoveryQuery; result: DiscoveryResult | null }

export interface Slice { key: string; label: string; count: number }
export interface OverviewDto {
  metrics: { total: number; highPotential: number; researched: number; decisionMakers: number; clientValue: number; valuedCount: number };
  byIndustry: Slice[]; byCity: Slice[]; byService: Slice[]; byBand: Slice[];
  trend: ({ week: string } & Record<C.OpportunityType, number>)[];
  recent: BusinessRow[]; top: BusinessRow[]; jobs: JobDto[];
}
