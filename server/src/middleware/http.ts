import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Request } from "express";
import type { z, ZodType } from "zod";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError, forbidden } from "../lib/errors";

export const body = <T extends ZodType>(req: Request, schema: T): z.output<T> => schema.parse(req.body ?? {});
export const query = <T extends ZodType>(req: Request, schema: T): z.output<T> => schema.parse(Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== "")));

/** Refuses writes sent from another site. Works alongside the SameSite cookie. */
export const sameOrigin: RequestHandler = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && origin !== env.APP_ORIGIN) throw forbidden("This request came from an unexpected address.");
  if (!origin && req.get("sec-fetch-site") && req.get("sec-fetch-site") !== "same-origin") throw forbidden("This request came from an unexpected address.");
  next();
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const first = err.issues[0]!;
    return void res.status(400).json({ error: { code: "INVALID_INPUT", message: first.message, field: first.path.join(".") || undefined } });
  }
  if (err instanceof AppError) return void res.status(err.status).json({ error: { code: err.code, message: err.message } });
  if (err?.code === "P2025") return void res.status(404).json({ error: { code: "NOT_FOUND", message: "Record not found." } });
  if (err?.code === "P2002") return void res.status(409).json({ error: { code: "CONFLICT", message: "That record already exists." } });
  if (typeof err?.status === "number" && err.status < 500) return void res.status(err.status).json({ error: { code: "BAD_REQUEST", message: "The request could not be read." } });
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong on our side. Try again." } });
};
