import { SERVICE_PHRASE, type Level, type RecommendationDto, type ServiceKey } from "@onesash/shared";
import { ROLE_FOR_SERVICE } from "./relevance";

const W: Record<Level, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };
/** A stated requirement always outweighs problems inferred from a website. */
const STATED_WEIGHT = 30;
/** A service must reach this weight before it is suggested alongside the main one. */
export const MATERIAL_WEIGHT = 6;

export interface MatchFinding { service: ServiceKey; observation: string; problem: string; improvement: string; confidence: Level; severity: Level; status: string }
export interface MatchInput {
  name: string;
  findings: MatchFinding[];
  stated: { service: ServiceKey; text: string }[];
  hasRelevantContact: boolean;
}

export function serviceWeights(input: Pick<MatchInput, "findings" | "stated">): Partial<Record<ServiceKey, number>> {
  const w: Partial<Record<ServiceKey, number>> = {};
  for (const f of input.findings) if (f.status !== "DISMISSED") w[f.service] = (w[f.service] ?? 0) + W[f.confidence] * W[f.severity] * (f.status === "VALIDATED" ? 1.5 : 1);
  for (const s of new Set(input.stated.map((x) => x.service))) w[s] = (w[s] ?? 0) + STATED_WEIGHT;
  return w;
}

const FIT: Record<ServiceKey, string> = {
  WEBSITE: "OneSash builds websites, so it can rebuild the pages where this friction appears and measure the change in enquiries.",
  AUTOMATION: "OneSash automates business workflows, so it can connect the existing contact channels before replacing any tools.",
  SEO: "OneSash offers search optimisation, so it can correct these fundamentals and then build content around real demand.",
  SAAS: "OneSash develops SaaS products, so it can deliver a small first version and extend it once people use it.",
};

export type RecommendationDraft = Omit<RecommendationDto, "provider" | "kind" | "provenance" | "updatedAt">;

export function matchSolution(input: MatchInput): RecommendationDraft | null {
  const weights = serviceWeights(input);
  const ranked = (Object.entries(weights) as [ServiceKey, number][]).sort((a, b) => b[1] - a[1]);
  const [primary] = ranked[0] ?? [];
  if (!primary) return null;
  const strength = (f: MatchFinding) => W[f.confidence] * W[f.severity] + (f.status === "VALIDATED" ? 5 : 0);
  const of = (s: ServiceKey) => input.findings.filter((f) => f.service === s && f.status !== "DISMISSED").sort((a, b) => strength(b) - strength(a));
  const stated = input.stated.find((s) => s.service === primary);
  const lead = of(primary)[0];
  const role = ROLE_FOR_SERVICE[primary];
  const additionalServices = ranked.slice(1).filter(([, w]) => w >= MATERIAL_WEIGHT).slice(0, 2).map(([service]) => {
    const f = of(service)[0];
    return { service, reason: f ? f.observation : "Mentioned in a public request." };
  });
  const validated = lead?.status === "VALIDATED";
  return {
    primaryService: primary,
    problem: stated ? `Publicly stated requirement: “${stated.text}”` : lead!.problem,
    problemConfidence: stated ? "HIGH" : lead!.confidence,
    whyItFits: `${stated ? "The request asks for this directly." : lead!.observation} ${FIT[primary]}`,
    additionalServices,
    relevantRole: role.label,
    roleReason: role.reason,
    outreachAngle: stated
      ? `Reply to the request itself. Offer one relevant example of ${SERVICE_PHRASE[primary]} work and ask a question about scope.`
      : `Open with one thing you saw: “${lead!.observation}” Ask how the team handles this today, then suggest: ${lead!.improvement}`,
    nextAction: !stated && !validated && lead!.confidence !== "HIGH"
      ? "Check the leading finding by visiting the site yourself, then mark it as validated."
      : input.hasRelevantContact ? "Review the relevant contact's details and prepare a personal first message." : `Identify the ${role.label.toLowerCase()} and record a public source for them.`,
    serviceWeights: weights,
  };
}
