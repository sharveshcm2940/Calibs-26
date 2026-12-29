export class AppError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const badRequest = (m: string) => new AppError(400, "BAD_REQUEST", m);
export const unauthorised = (m = "Sign in to continue.") => new AppError(401, "UNAUTHORISED", m);
export const forbidden = (m = "You don't have access to this.") => new AppError(403, "FORBIDDEN", m);
export const notFound = (what = "Record") => new AppError(404, "NOT_FOUND", `${what} not found.`);
export const conflict = (m: string) => new AppError(409, "CONFLICT", m);

/** A failure that will not improve by trying again (blocked by robots, bad URL, missing key). */
export class PermanentError extends Error {}
