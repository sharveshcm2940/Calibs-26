export const SERVICES = ["WEBSITE", "AUTOMATION", "SEO", "SAAS"] as const;
export type ServiceKey = (typeof SERVICES)[number];
export const SERVICE_LABEL: Record<ServiceKey, string> = {
  WEBSITE: "Website development",
  AUTOMATION: "Business automation",
  SEO: "Search engine optimisation",
  SAAS: "SaaS product development",
};
/** For use inside a sentence. */
export const SERVICE_PHRASE: Record<ServiceKey, string> = { WEBSITE: "website development", AUTOMATION: "business automation", SEO: "search engine optimisation", SAAS: "SaaS product development" };
export const SERVICE_SHORT: Record<ServiceKey, string> = { WEBSITE: "Website", AUTOMATION: "Automation", SEO: "SEO", SAAS: "SaaS" };

export const OPPORTUNITY_TYPES = ["EXISTING_DEMAND", "POTENTIAL_DEMAND", "GROWTH_SIGNAL"] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];
export const OPPORTUNITY_TYPE_LABEL: Record<OpportunityType, string> = {
  EXISTING_DEMAND: "Existing demand",
  POTENTIAL_DEMAND: "Potential demand",
  GROWTH_SIGNAL: "Growth signal",
};

export const LEVELS = ["LOW", "MEDIUM", "HIGH"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

export const COMPANY_SIZES = ["UNKNOWN", "MICRO", "SMALL", "MEDIUM", "LARGE"] as const;
export type CompanySize = (typeof COMPANY_SIZES)[number];
export const COMPANY_SIZE_LABEL: Record<CompanySize, string> = {
  UNKNOWN: "Not known",
  MICRO: "1–10 people",
  SMALL: "11–50 people",
  MEDIUM: "51–250 people",
  LARGE: "Over 250 people",
};

export const PIPELINE_STATUSES = ["NEW", "REVIEWING", "READY", "CONTACTED", "ARCHIVED"] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];
export const PIPELINE_STATUS_LABEL: Record<PipelineStatus, string> = {
  NEW: "New",
  REVIEWING: "In review",
  READY: "Ready for outreach",
  CONTACTED: "Contacted",
  ARCHIVED: "Archived",
};

export const SOURCE_KEYS = [
  "GOOGLE_PLACES", "OPENSTREETMAP", "WEB_SEARCH", "REDDIT", "PUBLIC_FORUMS",
  "STARTUP_COMMUNITIES", "APOLLO", "HUNTER", "LINKEDIN", "JUSTDIAL", "COMPANY_WEBSITE", "MANUAL",
] as const;
export type SourceKey = (typeof SOURCE_KEYS)[number];
export const SOURCE_LABEL: Record<SourceKey, string> = {
  GOOGLE_PLACES: "Google Business listings",
  OPENSTREETMAP: "OpenStreetMap",
  WEB_SEARCH: "Web search",
  REDDIT: "Reddit",
  PUBLIC_FORUMS: "Public forums",
  STARTUP_COMMUNITIES: "Hacker News",
  APOLLO: "Apollo",
  HUNTER: "Hunter",
  LINKEDIN: "LinkedIn",
  JUSTDIAL: "Justdial",
  COMPANY_WEBSITE: "Company website",
  MANUAL: "Added by hand",
};
export type Reliability = "HIGH" | "MEDIUM" | "LOW";

export type Provenance = "LIVE" | "CACHED" | "MANUAL" | "AI_INFERENCE";
export const PROVENANCE_LABEL: Record<Provenance, string> = {
  LIVE: "Live research",
  CACHED: "Cached research",
  MANUAL: "Entered by hand",
  AI_INFERENCE: "AI inference",
};
export type EvidenceKind = "OBSERVED_FACT" | "RULE_ASSESSMENT" | "AI_ASSESSMENT";
export const EVIDENCE_KIND_LABEL: Record<EvidenceKind, string> = {
  OBSERVED_FACT: "Observed",
  RULE_ASSESSMENT: "Rule-based assessment",
  AI_ASSESSMENT: "AI assessment",
};

export const SCORE_BANDS = ["STRATEGIC", "HIGH_POTENTIAL", "QUALIFIED", "LOW_POTENTIAL", "NOT_QUALIFIED"] as const;
export type ScoreBand = (typeof SCORE_BANDS)[number];
export const BAND_LABEL: Record<ScoreBand, string> = {
  STRATEGIC: "Strategic opportunity",
  HIGH_POTENTIAL: "High potential",
  QUALIFIED: "Qualified prospect",
  LOW_POTENTIAL: "Low potential",
  NOT_QUALIFIED: "Not qualified",
};
export const BAND_RANGE: Record<ScoreBand, string> = {
  STRATEGIC: "85–100", HIGH_POTENTIAL: "70–84", QUALIFIED: "50–69", LOW_POTENTIAL: "30–49", NOT_QUALIFIED: "0–29",
};
export function bandFor(total: number): ScoreBand {
  if (total >= 85) return "STRATEGIC";
  if (total >= 70) return "HIGH_POTENTIAL";
  if (total >= 50) return "QUALIFIED";
  if (total >= 30) return "LOW_POTENTIAL";
  return "NOT_QUALIFIED";
}

export const SCORE_COMPONENTS = [
  { key: "requirement", label: "Clear requirement or pain", max: 20 },
  { key: "businessValue", label: "Potential business value", max: 20 },
  { key: "serviceFit", label: "OneSash service fit", max: 15 },
  { key: "decisionMaker", label: "Decision-maker identified", max: 10 },
  { key: "growth", label: "Business growth potential", max: 10 },
  { key: "urgency", label: "Requirement urgency", max: 10 },
  { key: "multiService", label: "Multi-service opportunity", max: 10 },
  { key: "buyingSignals", label: "Buying signals", max: 5 },
] as const;
export type ScoreComponentKey = (typeof SCORE_COMPONENTS)[number]["key"];

export type FindingStatus = "OPEN" | "VALIDATED" | "DISMISSED";
export const FINDING_STATUS_LABEL: Record<FindingStatus, string> = { OPEN: "Needs validation", VALIDATED: "Validated", DISMISSED: "Dismissed" };

export type JobType = "DISCOVERY" | "BUSINESS_RESEARCH" | "COMPETITOR_ANALYSIS" | "CONTACT_VERIFICATION";
export const JOB_TYPE_LABEL: Record<JobType, string> = {
  DISCOVERY: "Discovery search",
  BUSINESS_RESEARCH: "Business research",
  COMPETITOR_ANALYSIS: "Competitor analysis",
  CONTACT_VERIFICATION: "Contact check",
};
export type JobStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
export const JOB_STATUS_LABEL: Record<JobStatus, string> = { QUEUED: "Queued", RUNNING: "Running", SUCCEEDED: "Complete", FAILED: "Failed", CANCELLED: "Cancelled" };

export type ContactStatus = "UNVERIFIED" | "INVALID_SYNTAX" | "DOMAIN_NOT_FOUND" | "NO_MAIL_SERVER" | "DOMAIN_ACCEPTS_MAIL" | "CONFIRMED";
export const CONTACT_STATUS_LABEL: Record<ContactStatus, string> = {
  UNVERIFIED: "Not checked",
  INVALID_SYNTAX: "Invalid address",
  DOMAIN_NOT_FOUND: "Domain not found",
  NO_MAIL_SERVER: "No mail server",
  DOMAIN_ACCEPTS_MAIL: "Domain accepts mail, mailbox unconfirmed",
  CONFIRMED: "Confirmed by your team",
};

export const INDUSTRIES = [
  "Construction", "Real estate", "Manufacturing", "Healthcare", "Education", "Hospitality", "Retail",
  "Logistics", "Professional services", "Software and startups", "Automotive", "Beauty and wellness", "Food and beverage",
] as const;
