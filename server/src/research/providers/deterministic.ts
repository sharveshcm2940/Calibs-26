import { detectService } from "@onesash/shared";
import { compareSubjects } from "../analysis/comparison";
import { matchSolution } from "../analysis/matching";
import { detectFindings } from "../analysis/rules";
import { analyseWebsite } from "../analysis/website";
import type { Classification, Providers } from "./types";

const DEMAND = /\b(looking for|looking to hire|seeking|in need of|(?:we|i) need|need (?:an?|some|help)|can (?:anyone|someone) recommend|any recommendations?|recommend (?:an?|me|a good)|who can (?:build|help|make)|want to hire|hiring an? (?:agency|freelancer|developer)|request for (?:proposal|quote)|rfp|quotes? for)\b/i;
const OFFER = /\b(i(?:'m| am) an? (?:freelance|web|full|seo)|for hire|we offer|our services include|available for (?:work|hire)|dm me for|hire me|seeking work|i built|show hn)\b/i;
const GROWTH = /\b(rais(?:ed|es) (?:\$|₹|€|£|rs|a |seed|series)|series [a-d]\b|seed round|funding round|expand(?:s|ing|ed) (?:to|into|its|our)|new (?:branch|office|plant|factory|store|facility)|opens? (?:its|a|new)|acquir(?:ed|es)|launch(?:es|ed) (?:its|a|new)|now hiring|we(?:'re| are) hiring)\b/i;
const BUDGET = /\b(budget|willing to pay|paid (?:project|work|gig))\b|(?:₹|\$|€|£|\brs\.?|\binr)\s?\d/i;
const URGENT = /\b(asap|urgent(?:ly)?|immediately|right away|by (?:next|the end of|this) (?:week|month)|this (?:week|month)|deadline|within \d+ (?:days|weeks))\b/i;

export function classifyText(text: string): Classification {
  const base = { service: detectService(text), mentionsBudget: BUDGET.test(text), mentionsUrgency: URGENT.test(text) };
  const demand = text.match(DEMAND);
  if (demand && !OFFER.test(text)) return { ...base, opportunityType: "EXISTING_DEMAND", reason: `Contains the phrase “${demand[0]}”` };
  const growth = text.match(GROWTH);
  if (growth) return { ...base, opportunityType: "GROWTH_SIGNAL", reason: `Contains the phrase “${growth[0]}”` };
  return { ...base, opportunityType: "POTENTIAL_DEMAND", reason: "No request or growth phrase found. Needs research" };
}

const meta = { name: "OneSash rules engine", kind: "RULE_ASSESSMENT" } as const;
export const deterministic: Providers = {
  research: { ...meta, collect: analyseWebsite, findProblems: async (ctx) => detectFindings(ctx) },
  opportunity: { ...meta, classify: classifyText },
  competitor: { ...meta, compare: async (s) => compareSubjects(s) },
  solution: { ...meta, match: async (i) => matchSolution(i) },
};
