import type { ResearchJob } from "@prisma/client";
import { closeAbandoned, claim, fail, heartbeat, succeed } from "./jobs/queue";
import { runJob } from "./jobs/handlers";
import { PermanentError } from "./lib/errors";
import { prisma } from "./lib/prisma";

const CONCURRENCY = 2;
const POLL_MS = 1500;
let stopping = false;

const linkFor = (j: ResearchJob) => (j.type === "DISCOVERY" ? `/radar?search=${j.id}` : j.type === "COMPETITOR_ANALYSIS" ? `/opportunities/${j.businessId}/competitors` : `/opportunities/${j.businessId}`);
async function notify(job: ResearchJob, ok: boolean, body: string) {
  if (!job.userId || (ok && job.type === "CONTACT_VERIFICATION")) return;
  await prisma.notification.create({ data: { userId: job.userId, title: `${job.title} ${ok ? "is complete" : "failed"}`, body, isError: !ok, link: linkFor(job) } });
}

export async function processJob(job: ResearchJob) {
  const beat = setInterval(() => void heartbeat(job).catch(() => {}), 30_000);
  try {
    const result = await runJob(job);
    if (await succeed(job, result)) await notify(job, true, `${result.summary.replace(/\.$/, "")}.`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // Database errors carry query details that do not belong in the interface.
    const known = !(e as { clientVersion?: string }).clientVersion;
    if (!known) console.error(`[worker] ${job.id}`, e);
    const text = known ? message : "Something went wrong while saving the result.";
    if (await fail(job, text, e instanceof PermanentError)) await notify(job, false, text);
    console.warn(`[worker] ${job.type} ${job.id} attempt ${job.attempts}: ${message.split("\n")[0]}`);
  } finally {
    clearInterval(beat);
  }
}

async function lane() {
  while (!stopping) {
    try {
      const job = await claim();
      if (job) { await processJob(job); continue; }
    } catch (e) { console.error("[worker]", e); }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

const HOUR = 3_600_000;
async function maintain() {
  await closeAbandoned();
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  // Unsaved search results are kept for a limited time. Google listing details are dropped after a day.
  await prisma.$executeRaw`UPDATE "ResearchJob" SET result = NULL WHERE type = 'DISCOVERY' AND result IS NOT NULL AND "finishedAt" < now() - interval '30 days'`;
  await prisma.$executeRaw`
    UPDATE "ResearchJob" SET result = jsonb_set(result, '{candidates}', (SELECT COALESCE(jsonb_agg(c), '[]') FROM jsonb_array_elements(result->'candidates') c WHERE c->>'source' <> 'GOOGLE_PLACES'))
    WHERE type = 'DISCOVERY' AND "finishedAt" < now() - interval '1 day' AND result->'candidates' @> '[{"source":"GOOGLE_PLACES"}]'`;
}

if (process.env.NODE_ENV !== "test") {
  for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { stopping = true; });
  console.log(`[worker] ready, ${CONCURRENCY} lanes`);
  const run = () => void maintain().catch((e) => console.error("[worker] maintenance", e));
  run();
  const timer = setInterval(run, HOUR / 12);
  await Promise.all(Array.from({ length: CONCURRENCY }, lane));
  clearInterval(timer);
  await prisma.$disconnect();
}
