import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import * as auth from "../controllers/auth";
import * as biz from "../controllers/businesses";
import * as insights from "../controllers/insights";
import * as ops from "../controllers/operations";
import { requireAdmin, requireUser } from "../middleware/auth";

const limited = (max: number, minutes: number, message: string) => rateLimit({ windowMs: minutes * 60_000, limit: max, standardHeaders: "draft-8", legacyHeaders: false, message: { error: { code: "RATE_LIMITED", message } } });

export function buildRoutes() {
  const r = Router();
  r.post("/auth/login", limited(10, 15, "Too many attempts. Try again in 15 minutes."), auth.login);

  r.use(requireUser);
  r.use(limited(600, 1, "Too many requests. Wait a moment and try again."));
  const jobLimit = limited(60, 10, "Too much research was started at once. Try again in a few minutes.");

  r.post("/auth/logout", auth.logout);
  r.get("/auth/me", auth.me);
  r.patch("/auth/me", auth.updateMe);
  r.post("/auth/password", limited(10, 15, "Too many attempts. Try again in 15 minutes."), auth.changePassword);
  r.get("/team", auth.listTeam);
  r.post("/team", requireAdmin, auth.addMember);
  r.patch("/team/:id", requireAdmin, auth.setMemberActive);

  r.get("/overview", insights.overview);
  r.get("/search", insights.globalSearch);

  r.get("/businesses", biz.list);
  r.post("/businesses", biz.create);
  r.get("/businesses/facets", biz.facets);
  r.get("/businesses/:id", biz.detail);
  r.patch("/businesses/:id", biz.update);
  r.delete("/businesses/:id", requireAdmin, biz.remove);
  r.post("/businesses/:id/discoveries", biz.addDiscovery);
  r.post("/businesses/:id/research", jobLimit, biz.research);
  r.post("/businesses/:id/comparison", jobLimit, biz.compare);
  r.get("/businesses/:id/competitor-suggestions", biz.suggestCompetitors);
  r.post("/businesses/:id/competitors", biz.addCompetitor);
  r.delete("/competitors/:id", biz.removeCompetitor);
  r.post("/businesses/:id/people", insights.addPerson);

  r.get("/comparisons", insights.comparisons);
  r.get("/findings", insights.findings);
  r.patch("/findings/:id", insights.setFindingStatus);
  r.get("/people", insights.people);
  r.patch("/people/:id", insights.editPerson);
  r.delete("/people/:id", insights.removePerson);
  r.post("/people/:id/contacts", jobLimit, insights.addContact);
  r.post("/contacts/:id/check", jobLimit, insights.checkContact);
  r.post("/contacts/:id/confirm", insights.confirmContact);
  r.delete("/contacts/:id", insights.removeContact);
  r.get("/recommendations", insights.recommendations);

  r.get("/sources", ops.sources);
  r.post("/discovery", jobLimit, ops.startSearch);
  r.get("/discovery/:id", ops.getSearch);
  r.post("/discovery/:id/save", ops.saveCandidates);
  r.get("/jobs", ops.jobs);
  r.get("/jobs/active", ops.activeJobs);
  r.post("/jobs/:id/cancel", ops.cancelJob);
  r.post("/jobs/:id/retry", jobLimit, ops.retryJob);
  r.get("/activity", ops.activity);
  r.get("/notifications", ops.notifications);
  r.post("/notifications/read", ops.readNotifications);

  r.get("/demo", ops.demoStatus);
  r.post("/demo", requireAdmin, ops.demoLoad);
  r.delete("/demo", requireAdmin, ops.demoClear);
  return r;
}
