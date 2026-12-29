import type { ComparisonResult, EvidenceKind, OpportunityType, Provenance, ServiceKey, WebsiteSnapshot } from "@onesash/shared";
import type { Subject } from "../analysis/comparison";
import type { MatchInput, RecommendationDraft } from "../analysis/matching";
import type { FindingDraft, RuleContext } from "../analysis/rules";

/** Every provider states how it reaches its results, and that label is stored with them. */
interface Provider { readonly name: string; readonly kind: Exclude<EvidenceKind, "OBSERVED_FACT">; readonly provenance?: Extract<Provenance, "AI_INFERENCE"> }

export interface ResearchProvider extends Provider {
  collect(url: string): Promise<WebsiteSnapshot>;
  findProblems(ctx: RuleContext): Promise<FindingDraft[]>;
}
export interface Classification { opportunityType: OpportunityType; reason: string; service: ServiceKey | null; mentionsBudget: boolean; mentionsUrgency: boolean }
export interface OpportunityProvider extends Provider { classify(text: string): Classification }
export interface CompetitorProvider extends Provider { compare(subjects: Subject[]): Promise<ComparisonResult> }
export interface SolutionMatchingProvider extends Provider { match(input: MatchInput): Promise<RecommendationDraft | null> }

export interface Providers { research: ResearchProvider; opportunity: OpportunityProvider; competitor: CompetitorProvider; solution: SolutionMatchingProvider }
