import { COMPANY_SIZES, OPPORTUNITY_TYPES, PIPELINE_STATUSES, SCORE_BANDS, SERVICES, SOURCE_KEYS, LEVELS } from "@onesash/shared";
import { z } from "zod";
import { normaliseUrl } from "../lib/text";

export const text = (max: number, label = "This field") => z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);
export const optText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`).nullish().transform((v) => v || null);
const toUrl = (v: string, ctx: z.RefinementCtx, label: string) => {
  try { const u = normaliseUrl(v); if (!u.hostname.includes(".")) throw 0; return u.href; } catch { ctx.addIssue({ code: "custom", message: `${label} must be a valid web address.` }); return z.NEVER; }
};
export const url = (label: string) => text(2000, label).transform((v, ctx) => toUrl(v, ctx, label));
export const optUrl = (label: string) => optText(2000).transform((v, ctx) => (v ? toUrl(v, ctx, label) : null));
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));
export const password = z.string({ error: "Password is required." }).min(12, "Use at least 12 characters.").max(200, "Use 200 characters or fewer.");
export const id = z.uuid("That link is not valid.");

export const service = z.enum(SERVICES);
export const oppType = z.enum(OPPORTUNITY_TYPES);
export const size = z.enum(COMPANY_SIZES);
export const status = z.enum(PIPELINE_STATUSES);
export const source = z.enum(SOURCE_KEYS);
export const mode = z.enum(["live", "demo"]).default("live");
export const page = { page: z.coerce.number().int().min(1).max(10_000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) };

export const listQuery = z.object({
  mode, q: z.string().trim().max(200).optional(), industry: z.string().max(100).optional(), city: z.string().max(100).optional(), service: service.optional(), band: z.enum(SCORE_BANDS).optional(), type: oppType.optional(),
  size: size.optional(), source: source.optional(), status: status.optional(), researched: z.enum(["yes", "no"]).optional(), sort: z.enum(["score", "recent", "name", "confidence", "value"]).default("score"), ...page,
});
export const findingQuery = z.object({ mode, q: z.string().trim().max(200).optional(), service: service.optional(), confidence: z.enum(LEVELS).optional(), category: z.string().max(100).optional(), status: z.enum(["OPEN", "VALIDATED", "DISMISSED"]).optional(), ...page });
export const peopleQuery = z.object({ mode, q: z.string().trim().max(200).optional(), confirmed: z.enum(["yes", "no"]).optional(), ...page });
export const jobQuery = z.object({ mode, type: z.enum(["DISCOVERY", "BUSINESS_RESEARCH", "COMPETITOR_ANALYSIS", "CONTACT_VERIFICATION"]).optional(), status: z.enum(["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"]).optional(), ...page });

export const newBusiness = z.object({
  name: text(160, "Name"), website: optUrl("Website"), industry: optText(100), city: optText(100), size: size.default("UNKNOWN"),
  sourceUrl: url("Source link"), evidence: text(1000, "Evidence"), opportunityType: oppType, requestedService: service.nullish().transform((v) => v ?? null),
});
export const newDiscovery = z.object({ sourceUrl: url("Source link"), evidence: text(1000, "Evidence"), opportunityType: oppType, requestedService: service.nullish().transform((v) => v ?? null) });
export const editBusiness = z.object({
  name: text(160, "Name"), website: optUrl("Website"), industry: optText(100), city: optText(100), country: optText(100), size, summary: optText(1000), status,
  estimatedValue: z.number().int("Use a whole number.").min(0, "Use zero or more.").max(2_000_000_000, "That value is too large.").nullable(), estimatedValueNote: optText(300),
}).partial();
export const newPerson = z.object({
  fullName: text(120, "Full name"), designation: text(120, "Designation"), profileUrl: optUrl("Profile link"), background: optText(1000), interests: optText(500), announcements: optText(1000), sourceUrl: url("Source link"),
});
export const editPerson = newPerson.partial().extend({ isConfirmed: z.boolean().optional() });
export const newContact = z.object({ email: z.string().trim().toLowerCase().min(3, "Email is required.").max(254), sourceUrl: url("Source link") });
export const search = z.object({
  text: z.string().trim().max(300).default(""), industry: optText(100), location: optText(100), service: service.nullish().transform((v) => v ?? null), size: size.nullish().transform((v) => v ?? null),
  keywords: optText(200), problem: optText(200), intent: z.enum(["EXPRESSED", "ANY"]).default("ANY"), sources: z.array(source).min(1, "Choose at least one source.").max(10),
}).refine((q) => q.text || q.industry || q.keywords || q.problem || q.service, "Describe what you are looking for.");
