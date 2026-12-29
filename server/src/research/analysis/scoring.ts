import { bandFor, SCORE_COMPONENTS, SERVICE_PHRASE, type CompanySize, type Level, type ScoreComponentKey, type ScoreDto, type ServiceKey } from "@onesash/shared";
import { MATERIAL_WEIGHT, serviceWeights, type MatchFinding } from "./matching";
import { relevanceOf } from "./relevance";

export const ENGINE_VERSION = "rules-1.0";

export interface ScoreInput {
  size: CompanySize;
  estimatedValue: number | null;
  primaryService: ServiceKey | null;
  findings: MatchFinding[];
  discoveries: { opportunityType: string; requestedService: ServiceKey | null; evidenceText: string; mentionsBudget: boolean; mentionsUrgency: boolean; publishedAt: Date | null; discoveredAt: Date }[];
  decisionMakers: { designation: string; isConfirmed: boolean; contactable: boolean }[];
  website: { read: boolean; hasStore: boolean; hasCareers: boolean; clientRendered: boolean; careersUrl?: string | null } | null;
  hasComparison: boolean;
  now?: Date;
}

type Part = { points: number; reasons: string[] };
const DAY = 86_400_000;

export function scoreOpportunity(i: ScoreInput): Omit<ScoreDto, "createdAt"> {
  const now = i.now ?? new Date();
  const live = i.findings.filter((f) => f.status !== "DISMISSED");
  const demand = i.discoveries.filter((d) => d.opportunityType === "EXISTING_DEMAND");
  const growth = i.discoveries.filter((d) => d.opportunityType === "GROWTH_SIGNAL");
  const weights = serviceWeights({ findings: i.findings, stated: demand.flatMap((d) => (d.requestedService ? [{ service: d.requestedService, text: d.evidenceText }] : [])) });
  const topWeight = i.primaryService ? (weights[i.primaryService] ?? 0) : 0;

  const parts: Record<ScoreComponentKey, Part> = {
    requirement: (() => {
      if (demand.length) return { points: 20, reasons: ["The need is stated publicly in a recorded source."] };
      const validated = live.filter((f) => f.status === "VALIDATED").length;
      const high = live.filter((f) => f.confidence === "HIGH" && f.severity !== "LOW").length;
      const other = live.length - high;
      const pts = Math.min(16, validated * 4 + high * 3 + Math.min(other, 5));
      const reasons = [];
      if (validated) reasons.push(`${validated} finding${validated > 1 ? "s" : ""} validated by your team.`);
      if (high) reasons.push(`${high} high-confidence finding${high > 1 ? "s" : ""} of medium or high severity.`);
      if (other) reasons.push(`${other} further finding${other > 1 ? "s" : ""} with less weight.`);
      return { points: pts, reasons: reasons.length ? [...reasons, "Inferred problems are capped at 16 points."] : ["No requirement or problem has been recorded."] };
    })(),
    businessValue: (() => {
      const size = { UNKNOWN: 0, MICRO: 3, SMALL: 6, MEDIUM: 10, LARGE: 12 }[i.size];
      const value = !i.estimatedValue ? 0 : i.estimatedValue >= 1_000_000 ? 8 : i.estimatedValue >= 500_000 ? 6 : i.estimatedValue >= 200_000 ? 4 : 2;
      return { points: size + value, reasons: [size ? `Company size adds ${size} of 12.` : "Company size is not known, so it adds nothing.", value ? `Your value estimate adds ${value} of 8.` : "No value estimate has been entered."] };
    })(),
    serviceFit: (() => {
      if (!i.primaryService) return { points: 0, reasons: ["No service has been matched yet."] };
      const pts = topWeight >= 30 ? 15 : topWeight >= 18 ? 13 : topWeight >= 12 ? 11 : topWeight >= 6 ? 8 : 4;
      return { points: pts, reasons: [`Evidence weight for ${SERVICE_PHRASE[i.primaryService]} is ${Math.round(topWeight)}.`] };
    })(),
    decisionMaker: (() => {
      const confirmed = i.decisionMakers.filter((d) => d.isConfirmed);
      if (!confirmed.length) return i.decisionMakers.length ? { points: 2, reasons: ["Names were found on the site, but nobody has confirmed them."] } : { points: 0, reasons: ["No decision-maker has been identified."] };
      const relevant = confirmed.some((d) => relevanceOf(d.designation, i.primaryService).level === "HIGH");
      const contact = confirmed.some((d) => d.contactable);
      return { points: 5 + (relevant ? 3 : 0) + (contact ? 2 : 0), reasons: ["A decision-maker is confirmed.", relevant ? "Their role matches the recommended service." : "Their role is not the closest match for the service.", contact ? "A sourced contact address is on a domain that accepts mail." : "No checked contact address yet."] };
    })(),
    growth: (() => {
      const pts = Math.min(10, growth.length * 5 + (i.website?.hasCareers ? 3 : 0));
      const reasons = [];
      if (growth.length) reasons.push(`${growth.length} growth signal${growth.length > 1 ? "s" : ""} recorded with a source.`);
      if (i.website?.hasCareers) reasons.push("The website has a careers section.");
      return { points: pts, reasons: reasons.length ? reasons : ["No growth signal has been recorded."] };
    })(),
    urgency: (() => {
      if (!demand.length) return { points: 0, reasons: ["No dated request, so urgency is unknown."] };
      const age = Math.min(...demand.map((d) => (now.getTime() - (d.publishedAt ?? d.discoveredAt).getTime()) / DAY));
      const recent = age <= 14 ? 6 : age <= 45 ? 4 : age <= 120 ? 2 : 0;
      const urgent = demand.some((d) => d.mentionsUrgency);
      return { points: recent + (urgent ? 4 : 0), reasons: [`The latest request is ${Math.max(0, Math.round(age))} days old.`, urgent ? "The request mentions a deadline or urgency." : "The request does not mention a deadline."] };
    })(),
    multiService: (() => {
      const n = Object.values(weights).filter((w) => w >= MATERIAL_WEIGHT).length;
      return { points: [0, 0, 5, 8, 10][n]!, reasons: [n > 1 ? `${n} services have enough evidence to matter.` : "Evidence supports at most one service."] };
    })(),
    buyingSignals: (() => {
      const budget = demand.some((d) => d.mentionsBudget);
      return { points: (demand.length ? 3 : 0) + (budget ? 2 : 0), reasons: [demand.length ? "They are asking for help publicly." : "No public request found.", budget ? "A budget is mentioned." : "No budget is mentioned."] };
    })(),
  };

  const components = SCORE_COMPONENTS.map(({ key, max }) => ({ key, maxPoints: max, points: Math.max(0, Math.min(max, parts[key].points)), reasons: parts[key].reasons }));
  const total = components.reduce((s, c) => s + c.points, 0);

  // Reported separately: a high score is not a prediction that the business will buy.
  let buyingPotential: Level | null = null;
  let buyingPotentialReason = "There is no direct sign of buying intent in the evidence, so this is left unknown.";
  if (demand.length) {
    const strong = demand.some((d) => d.mentionsBudget || d.mentionsUrgency);
    buyingPotential = strong ? "HIGH" : "MEDIUM";
    buyingPotentialReason = strong ? "They asked publicly and mentioned a budget or timeline." : "They asked publicly, without a budget or timeline.";
  } else if (growth.length) {
    buyingPotential = "LOW";
    buyingPotentialReason = "There are growth signals, but nobody has asked for help.";
  }

  const conf: [boolean, number, string][] = [
    [!!i.website?.read, 35, "Website read"],
    [!!i.website?.read && !i.website.clientRendered, 10, "Page content visible in HTML"],
    [i.discoveries.length > 0, 10, "Discovery source recorded"],
    [i.discoveries.length > 1, 10, "More than one source"],
    [i.decisionMakers.some((d) => d.isConfirmed), 15, "Decision-maker confirmed"],
    [i.hasComparison, 10, "Competitors compared"],
    [live.some((f) => f.status === "VALIDATED"), 10, "A finding validated by a person"],
  ];
  return {
    total, band: bandFor(total), components, buyingPotential, buyingPotentialReason, engineVersion: ENGINE_VERSION,
    researchConfidence: conf.reduce((s, [ok, p]) => s + (ok ? p : 0), 0),
    researchConfidenceReasons: conf.map(([ok, p, l]) => `${ok ? "+" + p : "0"} ${l}`),
  };
}
