import type { User } from "@prisma/client";
import type { CookieOptions, Request, RequestHandler, Response } from "express";
import { randomBytes } from "node:crypto";
import { env } from "../config/env";
import { forbidden, unauthorised } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { sha } from "../lib/text";

declare module "express-serve-static-core" { interface Request { user?: User; sessionId?: string } }

const COOKIE = "osi_session";
const SESSION_MS = 14 * 86_400_000;
const cookie: CookieOptions = { httpOnly: true, sameSite: "lax", secure: env.APP_ORIGIN.startsWith("https:"), path: "/" };

export async function startSession(res: Response, userId: string) {
  const token = randomBytes(32).toString("base64url");
  // Only the hash is stored, so a database leak does not expose usable sessions.
  await prisma.session.create({ data: { userId, tokenHash: sha(token), expiresAt: new Date(Date.now() + SESSION_MS) } });
  res.cookie(COOKIE, token, { ...cookie, maxAge: SESSION_MS });
}
export async function endSession(req: Request, res: Response) {
  if (req.sessionId) await prisma.session.deleteMany({ where: { id: req.sessionId } });
  res.clearCookie(COOKIE, cookie);
}

export const requireUser: RequestHandler = async (req, _res, next) => {
  const token = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const session = token ? await prisma.session.findUnique({ where: { tokenHash: sha(token) }, include: { user: true } }) : null;
  if (!session || session.expiresAt < new Date() || !session.user.isActive) throw unauthorised();
  req.user = session.user;
  req.sessionId = session.id;
  next();
};
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== "ADMIN") throw forbidden("Only an administrator can do this.");
  next();
};
