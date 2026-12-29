import compression from "compression";
import express from "express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { env } from "./config/env";
import { notFound } from "./lib/errors";
import { prisma } from "./lib/prisma";
import { errorHandler, sameOrigin } from "./middleware/http";
import { buildRoutes } from "./routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);
  // Inline styles are used by the chart and motion libraries.
  app.use(helmet({ contentSecurityPolicy: { directives: { "style-src": ["'self'", "'unsafe-inline'"], "img-src": ["'self'", "data:"], "upgrade-insecure-requests": env.APP_ORIGIN.startsWith("https:") ? [] : null } }, strictTransportSecurity: env.APP_ORIGIN.startsWith("https:") }));
  app.use(compression());
  app.get("/api/health", async (_req, res) => { await prisma.$queryRaw`SELECT 1`; res.json({ ok: true }); });
  app.use("/api", sameOrigin, express.json({ limit: "200kb" }), (_req, res, next) => { res.set("cache-control", "no-store"); next(); }, buildRoutes());
  app.use("/api", () => { throw notFound("Endpoint"); });
  const dist = fileURLToPath(new URL("../../client/dist", import.meta.url));
  if (env.NODE_ENV === "production" && existsSync(dist)) {
    app.use("/assets", express.static(`${dist}/assets`, { immutable: true, maxAge: "1y", fallthrough: false }));
    app.use(express.static(dist));
    app.get("/{*path}", (_req, res) => res.sendFile(`${dist}/index.html`));
  }
  app.use(errorHandler);
  return app;
}
