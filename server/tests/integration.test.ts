import request from "supertest";
import { MockAgent } from "undici";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { claim, fail } from "../src/jobs/queue";
import { setDispatcher } from "../src/lib/http";
import { hashPassword } from "../src/lib/password";
import { prisma } from "../src/lib/prisma";
import { processJob } from "../src/worker";

const PW = "a long test password";
let admin: ReturnType<typeof request.agent>;
let member: ReturnType<typeof request.agent>;
let mock: MockAgent;
const drain = async () => { for (let j = await claim(); j; j = await claim()) await processJob(j); };
const page = (body: string, head = "") => `<html lang="en"><head><title>Test company website</title>${head}</head><body><h1>Hi</h1><p>${"Good work done well for local people. ".repeat(15)}</p>${body}</body></html>`;
const html = { headers: { "content-type": "text/html" } };

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`TRUNCATE "User","Business","LeadSource","ResearchJob","ActivityLog" CASCADE`);
  const passwordHash = await hashPassword(PW);
  await prisma.user.createMany({ data: [{ email: "admin@test.example", name: "Admin", role: "ADMIN", passwordHash }, { email: "member@test.example", name: "Member", passwordHash }] });
  const app = createApp();
  admin = request.agent(app); member = request.agent(app);
  expect((await admin.post("/api/auth/login").send({ email: "Admin@test.example", password: PW })).status).toBe(200);
  await member.post("/api/auth/login").send({ email: "member@test.example", password: PW });
});
beforeEach(() => { mock = new MockAgent(); mock.disableNetConnect(); setDispatcher(mock); });
afterAll(() => prisma.$disconnect());

const addBusiness = async (name: string, website: string | null, extra = {}) => (await admin.post("/api/businesses").send({ name, website, industry: "Construction", city: "Chennai", size: "SMALL", sourceUrl: `https://www.justdial.com/${encodeURIComponent(name)}`, evidence: "Found in a directory", opportunityType: "POTENTIAL_DEMAND", ...extra }));

function site(host: string, routes: Record<string, string>) {
  const pool = mock.get(`https://${host}`);
  pool.intercept({ path: "/robots.txt" }).reply(200, "User-agent: *\nDisallow: /secret").persist();
  for (const [path, body] of Object.entries(routes)) pool.intercept({ path, method: "GET" }).reply(200, body, html).persist();
  pool.intercept({ path: () => true, method: "GET" }).reply(404, "missing").persist();
  pool.intercept({ path: () => true, method: "HEAD" }).reply(404).persist();
}

describe("access", () => {
  it("requires a session", async () => { for (const p of ["/overview", "/businesses", "/team", "/jobs"]) expect((await request(createApp()).get(`/api${p}`)).status).toBe(401); });
  it("rejects wrong passwords and foreign origins", async () => {
    expect((await request(createApp()).post("/api/auth/login").send({ email: "admin@test.example", password: "nope" })).status).toBe(401);
    expect((await admin.post("/api/notifications/read").set("origin", "https://evil.example")).status).toBe(403);
  });
  it("limits admin actions", async () => {
    expect((await member.post("/api/team").send({ name: "X", email: "x@test.example", password: PW, role: "ADMIN" })).status).toBe(403);
    expect((await member.delete("/api/businesses/00000000-0000-4000-8000-000000000000")).status).toBe(403);
  });
  it("ends sessions when an account is deactivated", async () => {
    const { body } = await admin.post("/api/team").send({ name: "Temp", email: "temp@test.example", password: PW, role: "MEMBER" });
    const temp = request.agent(createApp());
    await temp.post("/api/auth/login").send({ email: "temp@test.example", password: PW });
    expect((await temp.get("/api/auth/me")).status).toBe(200);
    await admin.patch(`/api/team/${body.id}`).send({ isActive: false });
    expect((await temp.get("/api/auth/me")).status).toBe(401);
    expect(JSON.stringify(body)).not.toContain("passwordHash");
  });
});

describe("businesses", () => {
  it("merges duplicates and recognises the source", async () => {
    const a = await addBusiness("Dup Builders", "https://dup-builders.com");
    const b = await addBusiness("Dup Builders Pvt Ltd", "www.dup-builders.com/about", { sourceUrl: "https://www.linkedin.com/company/dup" });
    expect(a.status).toBe(201); expect(b.status).toBe(200); expect(b.body.id).toBe(a.body.id);
    const d = (await admin.get(`/api/businesses/${a.body.id}`)).body;
    expect(d.discoveries.map((x: { source: string }) => x.source).sort()).toEqual(["JUSTDIAL", "LINKEDIN"]);
  });
  it("validates input", async () => {
    expect((await addBusiness("X", "not a url")).status).toBe(400);
    expect((await admin.get("/api/businesses/nope")).status).toBe(400);
    expect((await admin.get("/api/businesses/00000000-0000-4000-8000-000000000000")).status).toBe(404);
  });
});

describe("research pipeline", () => {
  it("reads a site, keeps decisions, reuses the cache and scores", async () => {
    const { body: { id } } = await addBusiness("Pipeline Build", "https://pipeline.com");
    site("pipeline.com", { "/": page(`<a href="/contact">Contact</a><a href="/about">About us</a><a href="/old">Old</a><a href="/secret">Secret</a><a href="tel:1">Call</a>`), "/contact": page("<p>Write to us</p>"), "/about": page("<div><h3>Asha Kumar</h3><p>Founder</p></div>") });
    expect((await admin.post(`/api/businesses/${id}/research`).send({})).status).toBe(202);
    expect((await admin.post(`/api/businesses/${id}/research`).send({})).status).toBe(409);
    await drain();
    let d = (await admin.get(`/api/businesses/${id}`)).body;
    expect(d.website.provenance).toBe("LIVE");
    expect(d.website.snapshot.brokenLinks.map((b: { url: string }) => b.url)).toEqual(["https://pipeline.com/old"]);
    expect(d.findings.length).toBeGreaterThan(4);
    expect(d.findings.every((f: { evidence: { sourceUrl: string }[] }) => f.evidence[0]!.sourceUrl.startsWith("https://pipeline.com/"))).toBe(true);
    expect(d.decisionMakers[0]).toMatchObject({ fullName: "Asha Kumar", isConfirmed: false });
    expect(d.recommendation).toBeTruthy();
    expect(d.scoreDetail.components).toHaveLength(8);
    expect(d.scoreDetail.components.reduce((s: number, c: { points: number }) => s + c.points, 0)).toBe(d.score);

    const f = d.findings.find((x: { category: string }) => x.category === "Enquiry journey");
    await admin.patch(`/api/findings/${f.id}`).send({ status: "VALIDATED" });
    await admin.post(`/api/businesses/${id}/research`).send({});
    await drain();
    d = (await admin.get(`/api/businesses/${id}`)).body;
    expect(d.website.provenance).toBe("CACHED");
    expect(d.findings.find((x: { id: string }) => x.id === f.id).status).toBe("VALIDATED");
    expect(d.reports).toHaveLength(2);
    expect((await admin.get("/api/notifications")).body.unread).toBeGreaterThan(0);
  });
  it("stops at robots.txt without retrying", async () => {
    const { body: { id } } = await addBusiness("Closed", "https://closed.com");
    mock.get("https://closed.com").intercept({ path: "/robots.txt" }).reply(200, "User-agent: *\nDisallow: /");
    await admin.post(`/api/businesses/${id}/research`).send({});
    await drain();
    const d = (await admin.get(`/api/businesses/${id}`)).body;
    expect(d.jobs[0]).toMatchObject({ status: "FAILED", attempts: 1 });
    expect(d.website.fetchError).toContain("robots.txt");
    expect(d.findings).toEqual([]);
  });
  it("does not follow a redirect to a private address", async () => {
    const { body: { id } } = await addBusiness("Redirector", "https://redirector.com");
    const pool = mock.get("https://redirector.com");
    pool.intercept({ path: "/robots.txt" }).reply(404, "");
    pool.intercept({ path: "/" }).reply(302, "", { headers: { location: "http://169.254.169.254/latest/meta-data" } });
    await admin.post(`/api/businesses/${id}/research`).send({});
    await drain();
    expect((await admin.get(`/api/businesses/${id}`)).body.jobs[0]).toMatchObject({ status: "FAILED", error: "That address is not public." });
  });
  it("compares competitors", async () => {
    const { body: { id } } = await addBusiness("Compare Me", "https://compare-me.com");
    site("compare-me.com", { "/": page("") });
    site("rival.com", { "/": page(`<a href="/blog">Blog</a><form><input name="name"><input type="email" name="email"><textarea></textarea></form>`, `<meta name="viewport" content="width=device-width">`) });
    expect((await admin.post(`/api/businesses/${id}/comparison`).send({})).status).toBe(409);
    await admin.post(`/api/businesses/${id}/competitors`).send({ name: "Rival", url: "rival.com", basis: "Same area" });
    await admin.post(`/api/businesses/${id}/comparison`).send({});
    await drain();
    const { comparison } = (await admin.get(`/api/businesses/${id}`)).body;
    expect(comparison.result.assessments.some((a: { type: string; title: string }) => a.type === "GAP" && a.title.includes("Content strategy"))).toBe(true);
  });
});

describe("discovery", () => {
  it("finds, labels and saves results once", async () => {
    mock.get("https://hn.algolia.com").intercept({ path: (p) => p.startsWith("/api/v1/search") }).reply(200, { hits: [
      { objectID: "1", title: "Looking for an SEO agency", story_text: "Budget $2000, <b>asap</b>", created_at: new Date().toISOString() },
      { objectID: "2", comment_text: "I'm a freelance SEO, hire me", created_at: new Date().toISOString() },
    ] });
    const { body: { jobId } } = await admin.post("/api/discovery").send({ text: "SEO requests", service: "SEO", intent: "EXPRESSED", sources: ["STARTUP_COMMUNITIES"] });
    await drain();
    let s = (await admin.get(`/api/discovery/${jobId}`)).body;
    expect(s.result.candidates).toHaveLength(1);
    const c = s.result.candidates[0];
    expect(c).toMatchObject({ opportunityType: "EXISTING_DEMAND", mentionsBudget: true, mentionsUrgency: true, requestedService: "SEO", sourceUrl: "https://news.ycombinator.com/item?id=1" });
    const one = (await admin.post(`/api/discovery/${jobId}/save`).send({ ids: [c.id] })).body.saved[0];
    const two = (await admin.post(`/api/discovery/${jobId}/save`).send({ ids: [c.id] })).body.saved[0];
    expect(two).toEqual({ id: one.id, created: false });
    s = (await admin.get(`/api/discovery/${jobId}`)).body;
    expect(s.result.candidates[0].savedBusinessId).toBe(one.id);
  });
  it("reads OpenStreetMap listings", async () => {
    mock.get("https://nominatim.openstreetmap.org").intercept({ path: (p) => p.startsWith("/search") }).reply(200, [{ boundingbox: ["12.9", "13.2", "80.1", "80.3"], display_name: "Chennai" }]);
    mock.get("https://overpass-api.de").intercept({ path: "/api/interpreter", method: "POST" }).reply(200, { elements: [{ type: "node", id: 7, tags: { name: "Map Builders", website: "mapbuilders.com" } }] });
    const { body: { jobId } } = await admin.post("/api/discovery").send({ industry: "Construction", location: "Chennai", sources: ["OPENSTREETMAP"] });
    await drain();
    expect((await admin.get(`/api/discovery/${jobId}`)).body.result.candidates[0]).toMatchObject({ name: "Map Builders", website: "https://mapbuilders.com/", opportunityType: "POTENTIAL_DEMAND", sourceUrl: "https://www.openstreetmap.org/node/7" });
  });
  it("searches Apollo and Hunter", async () => {
    let apollo = "";
    mock.get("https://api.apollo.io").intercept({ path: (p) => { apollo = decodeURIComponent(p); return true; }, method: "POST", headers: { "x-api-key": "test-apollo" } }).reply(200, { organizations: [{ id: "a1", name: "Apollo Builders", primary_domain: "apollobuilders.com" }] });
    mock.get("https://api.hunter.io").intercept({ path: "/v2/discover", method: "POST", headers: { "x-api-key": "test-hunter" }, body: (b) => JSON.parse(b).query === "Construction companies in Chennai" }).reply(200, { data: [{ domain: "hunterbuilders.com", organization: "Hunter Builders" }] });
    const { body: { jobId } } = await admin.post("/api/discovery").send({ industry: "Construction", location: "Chennai", sources: ["APOLLO", "HUNTER"] });
    await drain();
    const { candidates, sources } = (await admin.get(`/api/discovery/${jobId}`)).body.result;
    expect(sources.every((x: { status: string }) => x.status === "OK"), JSON.stringify(sources)).toBe(true);
    expect(candidates.map((c: { name: string; website: string }) => [c.name, c.website]).sort()).toEqual([["Apollo Builders", "https://apollobuilders.com/"], ["Hunter Builders", "https://hunterbuilders.com/"]]);
    expect(apollo).toContain("organization_locations[]=Chennai");
    expect((await admin.post(`/api/discovery/${jobId}/save`).send({ ids: candidates.map((c: { id: string }) => c.id) })).status).toBe(201);
  });
  it("adds Hunter contacts as unconfirmed, and only with a public source", async () => {
    const { id } = (await addBusiness("Contact Builders", "contactbuilders.com")).body;
    const person = { first_name: "Asha", last_name: "Kumar", position: "Managing Director", linkedin: null };
    mock.get("https://api.hunter.io").intercept({ path: (p) => p.startsWith("/v2/domain-search?domain=contactbuilders.com") }).reply(200, { data: { emails: [
      { ...person, value: "Asha@contactbuilders.com", sources: [{ uri: "http://contactbuilders.com/team" }] },
      { ...person, first_name: "Ravi", value: "ravi@contactbuilders.com", sources: [] },
    ] } }).times(2);
    for (let i = 0; i < 2; i++) expect((await admin.post(`/api/businesses/${id}/people/find`)).body).toEqual({ found: 1 });
    const { decisionMakers } = (await admin.get(`/api/businesses/${id}`)).body;
    expect(decisionMakers).toHaveLength(1);
    expect(decisionMakers[0]).toMatchObject({ fullName: "Asha Kumar", isConfirmed: false, provenance: "LIVE", contacts: [{ email: "asha@contactbuilders.com" }] });
    mock.get("https://api.hunter.io").intercept({ path: (p) => p.startsWith("/v2/domain-search") }).reply(401, {});
    expect((await admin.post(`/api/businesses/${id}/people/find`)).status).toBe(409);
    await prisma.researchJob.deleteMany({ where: { type: "CONTACT_VERIFICATION", status: "QUEUED" } });
  });
  it("refuses sources that are not connected", async () => {
    for (const key of ["GOOGLE_PLACES", "LINKEDIN", "JUSTDIAL"]) expect((await admin.post("/api/discovery").send({ text: "x", sources: [key] })).status, key).toBe(400);
  });
  it("hands each job to one worker and backs off after a failure", async () => {
    await prisma.researchJob.create({ data: { type: "DISCOVERY", title: "t", payload: {} } });
    const got = (await Promise.all(Array.from({ length: 6 }, claim))).filter(Boolean);
    expect(got).toHaveLength(1);
    expect(await fail(got[0]!, "x", false)).toBe(false);
    expect(await claim()).toBeNull();
    await prisma.researchJob.delete({ where: { id: got[0]!.id } });
  });
});
