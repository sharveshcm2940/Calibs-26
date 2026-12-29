import { buildOutreach, gmailComposeUrl, parseDiscoveryQuery, SCORE_COMPONENTS, type BusinessDetail } from "@onesash/shared";
import { describe, expect, it } from "vitest";
import { isPublicIp, assertPublicUrl } from "../src/lib/http";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { isAllowed, parseRobots } from "../src/lib/robots";
import { dedupeKey } from "../src/lib/text";
import { compareSubjects } from "../src/research/analysis/comparison";
import { matchSolution, type MatchFinding } from "../src/research/analysis/matching";
import { relevanceOf } from "../src/research/analysis/relevance";
import { detectFindings } from "../src/research/analysis/rules";
import { scoreOpportunity, type ScoreInput } from "../src/research/analysis/scoring";
import { analysePages, isPersonName, isRole, isTooNested, parsePage } from "../src/research/analysis/website";
import { classifyText } from "../src/research/providers/deterministic";
import { checkEmail, isValidEmail } from "../src/research/verification/email";

const extra = { requestedUrl: "https://a.example/", hasSitemap: false, linksChecked: 0, brokenLinks: [], pageSpeed: null, limitations: [] };
const analyse = (html: string, url = "https://a.example/") => analysePages([{ page: parsePage(html, url), status: 200, ms: 100, bytes: html.length }], extra);
const words = "Quality building work for homes and offices across the city. ".repeat(12);

describe("query parser", () => {
  it.each([
    ["Construction companies in Chennai that may need project management automation.", "Construction", "Chennai", "AUTOMATION", "ANY"],
    ["Startups in Bangalore looking for SaaS development.", "Software and startups", "Bangalore", "SAAS", "EXPRESSED"],
    ["Businesses publicly requesting SEO services.", null, null, "SEO", "EXPRESSED"],
    ["Manufacturers looking for inventory management software.", "Manufacturing", null, "AUTOMATION", "EXPRESSED"],
  ])("reads %s", (text, industry, location, service, intent) => expect(parseDiscoveryQuery(text)).toEqual({ industry, location, service, intent }));
});

describe("outreach email", () => {
  const finding = (status: string, observation: string) => ({ status, observation, service: "WEBSITE" });
  const draft = (findings: object[], discoveries: object[] = []) => buildOutreach({ business: { name: "Acme", findings, discoveries } as unknown as BusinessDetail, service: "WEBSITE", kind: "FIRST", recipient: "Asha Kumar", sender: "Sam" });
  it("mentions only validated findings", () => {
    const d = draft([finding("VALIDATED", "No form was found."), finding("OPEN", "Unchecked claim.")]);
    expect(d.body).toContain("Hi Asha,");
    expect(d.body).toContain("- No form was found.");
    expect(d.body).not.toContain("Unchecked");
    expect(draft([finding("OPEN", "Unchecked claim.")]).personalised).toBe(false);
  });
  it("refers to a public request", () => expect(draft([], [{ opportunityType: "EXISTING_DEMAND", requestedService: null, sourceUrl: "https://a.example/post" }]).body).toContain("https://a.example/post"));
  it("encodes the Gmail link", () => expect(new URL(gmailComposeUrl("a+b@c.com", "R&D = ₹5", "x\n\ny")).searchParams).toMatchObject(new URLSearchParams({ view: "cm", fs: "1", to: "a+b@c.com", su: "R&D = ₹5", body: "x\n\ny" })));
});

describe("outbound request safety", () => {
  it("rejects private and reserved addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"]) expect(isPublicIp(ip), ip).toBe(false);
    for (const ip of ["8.8.8.8", "104.16.1.1", "2606:4700::1111"]) expect(isPublicIp(ip), ip).toBe(true);
  });
  it("rejects unsafe URLs", async () => {
    for (const u of ["http://localhost/", "http://127.1/", "http://0x7f000001/", "http://[::1]/", "http://metadata.google.internal/", "https://example.com:8443/", "file:///etc/passwd"]) await expect(assertPublicUrl(new URL(u)), u).rejects.toThrow();
  });
});

describe("robots.txt", () => {
  const r = parseRobots("User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.pdf$\n\nUser-agent: OneSashIntelligence\nDisallow: /only-us\n", "SomethingElse/1.0");
  it("uses the longest match", () => {
    expect(isAllowed(r, new URL("https://a.example/private/x"))).toBe(false);
    expect(isAllowed(r, new URL("https://a.example/private/open/x"))).toBe(true);
    expect(isAllowed(r, new URL("https://a.example/f.pdf"))).toBe(false);
    expect(isAllowed(r, new URL("https://a.example/f.pdfx"))).toBe(true);
  });
  it("prefers a group that names this agent", () => {
    const own = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: OneSashIntelligence\nDisallow: /x", "OneSashIntelligence/1.0");
    expect(isAllowed(own, new URL("https://a.example/ok"))).toBe(true);
    expect(isAllowed(own, new URL("https://a.example/x"))).toBe(false);
  });
});

describe("website analysis", () => {
  it("reads forms, contact links, people and metadata", () => {
    const s = analyse(`<html lang="en"><head><title>Acme Builders Chennai</title><meta name="viewport" content="width=device-width"><meta name="description" content="Builders"></head><body><h1>Acme</h1><p>${words}</p>
      <form><input name="full_name"><input type="email" name="email"><textarea name="message"></textarea></form><a href="tel:+911">Call</a><a href="mailto:Hi@a.example?subject=x">Mail</a><a href="/projects">Our projects</a>
      <div><h3>Asha Kumar</h3><p>Managing Director</p></div><div><h3>Our Team</h3><p>Founder</p></div></body></html>`);
    expect(s).toMatchObject({ enquiryFormUrl: "https://a.example/", phoneLinks: 1, emails: ["hi@a.example"], catalogueUrl: "https://a.example/projects", hasViewport: true, clientRendered: false });
    expect(s.people).toEqual([{ name: "Asha Kumar", role: "Managing Director", url: "https://a.example/" }]);
  });
  it("does not treat a newsletter box or a login as an enquiry form", () => {
    expect(analyse(`<body><p>${words}</p><form><input type="email" name="email"></form><form><input name="name"><input name="email"><input type="password"></form></body>`).enquiryFormUrl).toBeNull();
  });
  it("makes no missing-feature claims about a page drawn by JavaScript", () => {
    const s = analyse(`<head><title>A complete application title</title><meta name="viewport" content="width=device-width"><meta name="description" content="x"></head><body><div id="root"></div><script src="/a.js"></script></body>`);
    expect(s.clientRendered).toBe(true);
    expect(detectFindings({ industry: "Construction", snapshot: s }).map((f) => f.ruleKey)).toEqual(["no-structured-search-setup"]);
  });
  it("applies industry rules only where they belong", () => {
    const snapshot = analyse(`<body><p>${words}</p></body>`);
    expect(detectFindings({ industry: null, snapshot }).some((f) => f.ruleKey === "no-booking")).toBe(false);
    expect(detectFindings({ industry: "Healthcare", snapshot }).some((f) => f.ruleKey === "no-booking")).toBe(true);
  });
  it("never states a financial loss", () => {
    for (const f of detectFindings({ industry: "Construction", snapshot: analyse(`<body><p>${words}</p></body>`) })) expect(`${f.problem} ${f.impact}`).not.toMatch(/₹|\$|\blosing\b|\d+%/);
  });
  it("refuses markup nested deeply enough to stall the parser", () => {
    const started = performance.now();
    expect(() => parsePage("<div>".repeat(200_000), "https://a.example/")).toThrow(/nested too deeply/);
    expect(() => parsePage("<svg/><path>".repeat(100_000), "https://a.example/")).toThrow(/nested too deeply/);
    expect(isTooNested("<script>".repeat(150_000))).toBe(false);
    expect(isTooNested("<svg><path/><g></g></svg>".repeat(5000))).toBe(false);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(() => parsePage("<ul>" + "<li>item<p>text".repeat(5000) + "</ul>", "https://a.example/")).not.toThrow();
  });
  it("stays quick on a very wide page", () => {
    const started = performance.now();
    analyse(`<body>${"<div><a href='/x'>Our products</a><p>CEO</p></div>".repeat(25_000)}</body>`);
    expect(performance.now() - started).toBeLessThan(6000);
  });
  it("recognises roles and names conservatively", () => {
    for (const r of ["Founder", "Co-Founder & CEO", "Managing Director", "Head of Marketing", "CTO"]) expect(isRole(r), r).toBe(true);
    for (const r of ["Our founder built this in 1990", "Director's cut", "Services"]) expect(isRole(r), r).toBe(false);
    expect(isPersonName("Dr. Nila Raman")).toBe(true);
    for (const n of ["Our Leadership", "Read More", "Contact Us"]) expect(isPersonName(n), n).toBe(false);
  });
});

describe("classification", () => {
  it("separates requests, offers and growth", () => {
    expect(classifyText("We are looking for an SEO agency, budget ₹50000, asap")).toMatchObject({ opportunityType: "EXISTING_DEMAND", service: "SEO", mentionsBudget: true, mentionsUrgency: true });
    expect(classifyText("I'm a freelance developer looking for work").opportunityType).not.toBe("EXISTING_DEMAND");
    expect(classifyText("Company opens a new factory in Pune").opportunityType).toBe("GROWTH_SIGNAL");
    expect(classifyText("Family bakery since 1970").opportunityType).toBe("POTENTIAL_DEMAND");
  });
});

const finding = (p: Partial<MatchFinding>): MatchFinding => ({ service: "WEBSITE", observation: "Seen.", problem: "Problem.", improvement: "Fix.", confidence: "HIGH", severity: "HIGH", status: "OPEN", ...p });
const base: ScoreInput = { size: "UNKNOWN", estimatedValue: null, primaryService: null, findings: [], discoveries: [], decisionMakers: [], website: null, hasComparison: false };

describe("matching", () => {
  it("lets a stated need outweigh inferred problems", () => {
    expect(matchSolution({ name: "A", findings: [finding({}), finding({})], stated: [{ service: "SEO", text: "Need SEO" }], hasRelevantContact: false })).toMatchObject({ primaryService: "SEO", problemConfidence: "HIGH", relevantRole: "Marketing head" });
  });
  it("does not recommend every service", () => {
    const m = matchSolution({ name: "A", findings: [finding({}), finding({ service: "SEO" }), finding({ service: "AUTOMATION" }), finding({ service: "SAAS" })], stated: [], hasRelevantContact: false })!;
    expect(m.additionalServices).toHaveLength(2);
  });
  it("ignores dismissed findings and returns nothing without evidence", () => expect(matchSolution({ name: "A", findings: [finding({ status: "DISMISSED" })], stated: [], hasRelevantContact: false })).toBeNull());
  it("links roles to services", () => {
    expect(relevanceOf("Head of Operations", "AUTOMATION").level).toBe("HIGH");
    expect(relevanceOf("CTO", "SAAS").level).toBe("HIGH");
    expect(relevanceOf("Marketing Manager", "SEO").level).toBe("HIGH");
    expect(relevanceOf("CTO", "SEO").level).toBe("LOW");
  });
});

describe("scoring", () => {
  it("gives nothing for nothing, and explains it", () => {
    const s = scoreOpportunity(base);
    expect(s).toMatchObject({ total: 0, band: "NOT_QUALIFIED", buyingPotential: null, researchConfidence: 0 });
    expect(s.components.every((c) => c.reasons.length > 0)).toBe(true);
  });
  it("has weights that add up to 100", () => expect(SCORE_COMPONENTS.reduce((t, c) => t + c.max, 0)).toBe(100));
  it("can reach 100, is repeatable and never passes a maximum", () => {
    const now = new Date("2026-01-10");
    const d = { opportunityType: "EXISTING_DEMAND", requestedService: "AUTOMATION" as const, evidenceText: "x", mentionsBudget: true, mentionsUrgency: true, publishedAt: new Date("2026-01-08"), discoveredAt: now };
    const input: ScoreInput = { ...base, now, size: "LARGE", estimatedValue: 5_000_000, primaryService: "AUTOMATION", findings: [finding({}), finding({ service: "SEO" }), finding({ service: "SAAS" })], discoveries: [d, { ...d, opportunityType: "GROWTH_SIGNAL" }, { ...d, opportunityType: "GROWTH_SIGNAL" }], decisionMakers: [{ designation: "COO", isConfirmed: true, contactable: true }] };
    const s = scoreOpportunity(input);
    expect(s).toMatchObject({ total: 100, band: "STRATEGIC", buyingPotential: "HIGH" });
    expect(scoreOpportunity(input)).toEqual(s);
  });
  it("keeps buying potential unknown when a high score comes only from inference", () => {
    const s = scoreOpportunity({ ...base, size: "LARGE", estimatedValue: 5_000_000, primaryService: "WEBSITE", findings: Array.from({ length: 8 }, () => finding({ status: "VALIDATED" })) });
    expect(s.total).toBeGreaterThanOrEqual(50);
    expect(s.buyingPotential).toBeNull();
  });
});

describe("comparison", () => {
  it("reports unread competitors as unknown and never as weak", () => {
    const r = compareSubjects([{ id: "1", name: "P", url: "", isProspect: true, snapshot: analyse(`<body><p>${words}</p></body>`), error: null }, { id: "2", name: "C", url: "", isProspect: false, snapshot: null, error: "Blocked by robots.txt" }]);
    expect(r.criteria.every((c) => c.cells[1]!.rating === "unknown")).toBe(true);
    expect(r.assessments).toEqual([]);
  });
});

describe("email checks", () => {
  const none = Object.assign(new Error(), { code: "ENOTFOUND" });
  it("validates syntax", () => {
    for (const e of ["a@b.co", "first.last+tag@sub.example.com"]) expect(isValidEmail(e), e).toBe(true);
    for (const e of ["a@b", "a..b@c.com", "@c.com", "a b@c.com", "a@-c.com"]) expect(isValidEmail(e), e).toBe(false);
  });
  it("never claims a mailbox exists", async () => {
    const r = await checkEmail("x@a.com", { mx: async () => [{ exchange: "mx2", priority: 20 }, { exchange: "mx1", priority: 10 }], address: async () => [] });
    expect(r).toMatchObject({ status: "DOMAIN_ACCEPTS_MAIL", mxHosts: ["mx1", "mx2"] });
    expect(r.detail).toContain("does not prove");
  });
  it("tells missing domains, null MX and DNS outages apart", async () => {
    expect((await checkEmail("x@a.com", { mx: async () => { throw none; }, address: async () => { throw none; } })).status).toBe("DOMAIN_NOT_FOUND");
    expect((await checkEmail("x@a.com", { mx: async () => [{ exchange: "", priority: 0 }], address: async () => ["1.1.1.1"] })).status).toBe("NO_MAIL_SERVER");
    await expect(checkEmail("x@a.com", { mx: async () => { throw Object.assign(new Error(), { code: "ETIMEOUT" }); }, address: async () => [] })).rejects.toThrow(/tried again/);
  });
});

it("builds duplicate keys", () => {
  expect(dedupeKey({ name: "A", website: "https://www.acme.com/x" })).toBe(dedupeKey({ name: "B", website: "acme.com" }));
  expect(dedupeKey({ name: "Acme Pvt. Ltd.", city: "Chennai" })).toBe(dedupeKey({ name: "ACME", city: "chennai" }));
  expect(dedupeKey({ name: "A", website: "https://facebook.com/a" })).not.toBe(dedupeKey({ name: "B", website: "https://facebook.com/b" }));
});
it("hashes passwords", async () => {
  const h = await hashPassword("correct horse battery");
  expect(await verifyPassword("correct horse battery", h)).toBe(true);
  expect(await verifyPassword("wrong", h)).toBe(false);
});
