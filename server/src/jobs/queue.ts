import type { JobType, Prisma, ResearchJob } from "@prisma/client";
import { conflict } from "../lib/errors";
import { prisma } from "../lib/prisma";

export const STALE_MS = 120_000;

export async function enqueue(job: { type: JobType; title: string; userId: string; businessId?: string; payload: Prisma.InputJsonValue; activeKey?: string }) {
  try {
    return await prisma.researchJob.create({ data: job });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw conflict("This is already queued or running.");
    throw e;
  }
}

/** Takes one due job. SKIP LOCKED lets several workers run without collecting the same job twice. */
export async function claim(): Promise<ResearchJob | null> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE "ResearchJob" SET status = 'RUNNING', "lockedAt" = now(), "startedAt" = COALESCE("startedAt", now()), attempts = attempts + 1, "updatedAt" = now()
    WHERE id = (
      SELECT id FROM "ResearchJob"
      WHERE attempts < "maxAttempts"
        AND ((status = 'QUEUED' AND "runAfter" <= now()) OR (status = 'RUNNING' AND "lockedAt" < now() - ${STALE_MS} * interval '1 millisecond'))
      ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING id`;
  return rows[0] ? prisma.researchJob.findUnique({ where: { id: rows[0].id } }) : null;
}

/** `attempts` acts as a fencing token, so a worker that lost its lock cannot write a result. */
const owned = (job: ResearchJob) => ({ id: job.id, status: "RUNNING" as const, attempts: job.attempts });
export const heartbeat = (job: ResearchJob) => prisma.researchJob.updateMany({ where: owned(job), data: { lockedAt: new Date() } });
export const succeed = async (job: ResearchJob, result: Prisma.InputJsonValue) =>
  (await prisma.researchJob.updateMany({ where: owned(job), data: { status: "SUCCEEDED", result, error: null, finishedAt: new Date(), activeKey: null, lockedAt: null } })).count > 0;

export async function fail(job: ResearchJob, error: string, permanent: boolean) {
  const final = permanent || job.attempts >= job.maxAttempts;
  const { count } = await prisma.researchJob.updateMany({
    where: owned(job),
    data: final
      ? { status: "FAILED", error, finishedAt: new Date(), activeKey: null, lockedAt: null }
      : { status: "QUEUED", error, lockedAt: null, runAfter: new Date(Date.now() + 15_000 * 2 ** (job.attempts - 1)) },
  });
  return count > 0 && final;
}

/** Closes jobs whose worker died on the last attempt. */
export const closeAbandoned = () => prisma.$executeRaw`
  UPDATE "ResearchJob" SET status = 'FAILED', error = 'The worker stopped before this finished.', "finishedAt" = now(), "activeKey" = NULL, "lockedAt" = NULL, "updatedAt" = now()
  WHERE status = 'RUNNING' AND attempts >= "maxAttempts" AND "lockedAt" < now() - ${STALE_MS} * interval '1 millisecond'`;
