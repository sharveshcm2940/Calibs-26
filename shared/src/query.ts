import { INDUSTRIES, type ServiceKey } from "./constants";

const INDUSTRY_WORDS: [RegExp, (typeof INDUSTRIES)[number]][] = [
  [/\b(construction|builders?|contractors?|civil engineering)\b/i, "Construction"],
  [/\b(real estate|realty|property|properties|realtors?)\b/i, "Real estate"],
  [/\b(manufactur\w*|factor(y|ies)|fabricat\w*|industrial)\b/i, "Manufacturing"],
  [/\b(clinics?|hospitals?|dentists?|dental|doctors?|healthcare|medical)\b/i, "Healthcare"],
  [/\b(schools?|colleges?|coaching|training institutes?|education|tutors?)\b/i, "Education"],
  [/\b(hotels?|resorts?|hospitality|travel agenc(y|ies))\b/i, "Hospitality"],
  [/\b(restaurants?|cafes?|caf[eé]s?|bakery|bakeries|caterers?|catering)\b/i, "Food and beverage"],
  [/\b(retail\w*|shops?|stores?|boutiques?|e-?commerce)\b/i, "Retail"],
  [/\b(logistics|transport\w*|freight|warehous\w*|couriers?)\b/i, "Logistics"],
  [/\b(law firms?|lawyers?|accountants?|consultan\w*|architects?)\b/i, "Professional services"],
  [/\b(start-?ups?|software compan\w*|tech compan\w*)\b/i, "Software and startups"],
  [/\b(car dealers?|dealerships?|automotive|garages?|auto repair)\b/i, "Automotive"],
  [/\b(salons?|spas?|gyms?|fitness|beauty|wellness)\b/i, "Beauty and wellness"],
];

const SERVICE_WORDS: [RegExp, ServiceKey][] = [
  [/\b(seo|search engine|search ranking|google ranking|organic traffic|rank(ing)? on google)\b/i, "SEO"],
  [/\b(saas|mvp|web app(lication)?|mobile app|product development|custom software|software development|technical co-?founder)\b/i, "SAAS"],
  [/\b(automat\w*|crm|erp|inventory|project management|workflow|scheduling|invoic\w*|lead management|integration)\b/i, "AUTOMATION"],
  [/\b(web ?sites?|web design\w*|web develop\w*|landing pages?|redesign|online store|wordpress|shopify)\b/i, "WEBSITE"],
];

export function detectService(text: string): ServiceKey | null {
  return SERVICE_WORDS.find(([re]) => re.test(text))?.[1] ?? null;
}
export function detectIndustry(text: string): string | null {
  return INDUSTRY_WORDS.find(([re]) => re.test(text))?.[1] ?? null;
}

export interface ParsedQuery { industry: string | null; location: string | null; service: ServiceKey | null; intent: "EXPRESSED" | "ANY" }

/** Turns a plain sentence into search filters with fixed rules, so the user can see and correct every one. */
export function parseDiscoveryQuery(text: string): ParsedQuery {
  const loc = text.match(/\b(?:in|near|around|across)\s+([A-Z][\p{L}.-]+(?:\s+[A-Z][\p{L}.-]+){0,2})/u);
  return {
    industry: detectIndustry(text),
    location: loc?.[1]?.replace(/[.,]+$/, "") ?? null,
    service: detectService(text),
    intent: /\b(request\w*|looking for|seeking|need(s|ing)?|asking for|hiring)\b/i.test(text) && !/\bmay need\b/i.test(text) ? "EXPRESSED" : "ANY",
  };
}
