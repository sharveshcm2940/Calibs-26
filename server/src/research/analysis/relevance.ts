import type { Level, ServiceKey } from "@onesash/shared";

type Role = "founder" | "marketing" | "operations" | "technology" | "director" | "other";
const ROLE_PATTERNS: [Role, RegExp][] = [
  ["founder", /founder|\bceo\b|chief executive|managing director|managing partner|owner|proprietor|president|chairman/i],
  ["marketing", /marketing|\bcmo\b|growth|brand/i],
  ["operations", /operation|\bcoo\b/i],
  ["technology", /\bcto\b|\bcio\b|technology|technical|engineering|head of it/i],
  ["director", /director/i],
];
export const roleOf = (designation: string): Role => ROLE_PATTERNS.find(([, re]) => re.test(designation))?.[0] ?? "other";

export const ROLE_FOR_SERVICE: Record<ServiceKey, { primary: Role[]; secondary: Role[]; label: string; reason: string }> = {
  WEBSITE: { primary: ["founder", "marketing"], secondary: ["director"], label: "Founder or marketing head", reason: "A website redesign affects brand and enquiries, which these roles usually own." },
  SEO: { primary: ["marketing"], secondary: ["founder", "director"], label: "Marketing head", reason: "Search visibility normally sits in the marketing plan and budget." },
  AUTOMATION: { primary: ["operations"], secondary: ["founder", "director", "technology"], label: "Operations head", reason: "Operations usually owns the manual steps that automation would replace." },
  SAAS: { primary: ["founder", "technology"], secondary: ["director"], label: "Founder or CTO", reason: "A custom product is a strategic and technical commitment that these roles usually approve." },
};

export function relevanceOf(designation: string, service: ServiceKey | null): { level: Level; reason: string } {
  if (!service) return { level: "LOW", reason: "No recommended service yet, so relevance cannot be judged." };
  const map = ROLE_FOR_SERVICE[service];
  const role = roleOf(designation);
  if (map.primary.includes(role)) return { level: "HIGH", reason: map.reason };
  if (map.secondary.includes(role)) return { level: "MEDIUM", reason: `Likely to influence the decision, though the first contact is usually the ${map.label.toLowerCase()}.` };
  return { level: "LOW", reason: `This role is less likely to own the decision. Look for the ${map.label.toLowerCase()}.` };
}
