import type { RequestHandler } from "express";
import { z } from "zod";
import { conflict, notFound, unauthorised } from "../lib/errors";
import { hashPassword, verifyPassword } from "../lib/password";
import { prisma } from "../lib/prisma";
import { endSession, startSession } from "../middleware/auth";
import { body } from "../middleware/http";
import { toUser } from "../services/serialize";
import { email, id, password, text } from "./schemas";

const dummy = hashPassword("a password nobody uses");

export const login: RequestHandler = async (req, res) => {
  const input = body(req, z.object({ email: z.string().trim().toLowerCase().max(254), password: z.string().max(200) }));
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // The same work is done for unknown addresses, so timing does not reveal who has an account.
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await dummy));
  if (!user || !ok || !user.isActive) throw unauthorised("The email or password is not correct.");
  await startSession(res, user.id);
  res.json(toUser(user));
};
export const logout: RequestHandler = async (req, res) => { await endSession(req, res); res.status(204).end(); };
export const me: RequestHandler = (req, res) => { res.json(toUser(req.user!)); };
export const updateMe: RequestHandler = async (req, res) => {
  const { name } = body(req, z.object({ name: text(100, "Name") }));
  res.json(toUser(await prisma.user.update({ where: { id: req.user!.id }, data: { name } })));
};
export const changePassword: RequestHandler = async (req, res) => {
  const input = body(req, z.object({ current: z.string().max(200), next: password }));
  if (!(await verifyPassword(input.current, req.user!.passwordHash))) throw conflict("Your current password is not correct.");
  await prisma.$transaction([
    prisma.user.update({ where: { id: req.user!.id }, data: { passwordHash: await hashPassword(input.next) } }),
    prisma.session.deleteMany({ where: { userId: req.user!.id, id: { not: req.sessionId } } }),
  ]);
  res.status(204).end();
};

export const listTeam: RequestHandler = async (_req, res) => { res.json((await prisma.user.findMany({ orderBy: { createdAt: "asc" } })).map(toUser)); };
export const addMember: RequestHandler = async (req, res) => {
  const input = body(req, z.object({ name: text(100, "Name"), email, password, role: z.enum(["ADMIN", "MEMBER"]) }));
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw conflict("Someone already uses that email address.");
  res.status(201).json(toUser(await prisma.user.create({ data: { name: input.name, email: input.email, role: input.role, passwordHash: await hashPassword(input.password) } })));
};
export const setMemberActive: RequestHandler = async (req, res) => {
  const { isActive } = body(req, z.object({ isActive: z.boolean() }));
  const target = await prisma.user.findUnique({ where: { id: id.parse(req.params.id) } });
  if (!target) throw notFound("Team member");
  if (target.id === req.user!.id) throw conflict("You can't deactivate your own account.");
  const user = await prisma.user.update({ where: { id: target.id }, data: { isActive } });
  if (!isActive) await prisma.session.deleteMany({ where: { userId: user.id } });
  res.json(toUser(user));
};
