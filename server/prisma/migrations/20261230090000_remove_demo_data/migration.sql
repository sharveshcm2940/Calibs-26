-- Remove the fictional records first. Without the flag they would look like real businesses.
-- Related evidence, findings, people, scores and activity are removed by cascade.
DELETE FROM "ResearchJob" WHERE "isDemo";
DELETE FROM "Business" WHERE "isDemo";
DELETE FROM "LeadSource" s WHERE NOT EXISTS (SELECT 1 FROM "DiscoveryRecord" d WHERE d."sourceId" = s."id");

-- Replace the enum without its DEMO value.
CREATE TYPE "Provenance_new" AS ENUM ('LIVE', 'CACHED', 'MANUAL', 'AI_INFERENCE');
ALTER TABLE "BusinessWebsite" ALTER COLUMN "provenance" DROP DEFAULT;
ALTER TABLE "Competitor" ALTER COLUMN "provenance" DROP DEFAULT;
ALTER TABLE "BusinessWebsite" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "DiscoveryRecord" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "ResearchReport" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "Competitor" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "CompetitorAnalysis" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "Evidence" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "PainPoint" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "DecisionMaker" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
ALTER TABLE "SolutionRecommendation" ALTER COLUMN "provenance" TYPE "Provenance_new" USING ("provenance"::text::"Provenance_new");
DROP TYPE "Provenance";
ALTER TYPE "Provenance_new" RENAME TO "Provenance";
ALTER TABLE "BusinessWebsite" ALTER COLUMN "provenance" SET DEFAULT 'LIVE';
ALTER TABLE "Competitor" ALTER COLUMN "provenance" SET DEFAULT 'LIVE';

-- Dropping the column also drops the indexes that used it.
ALTER TABLE "Business" DROP COLUMN "isDemo";
ALTER TABLE "ResearchJob" DROP COLUMN "isDemo";
CREATE UNIQUE INDEX "Business_dedupeKey_key" ON "Business"("dedupeKey");
CREATE INDEX "Business_score_idx" ON "Business"("score" DESC);
CREATE INDEX "Business_createdAt_idx" ON "Business"("createdAt");
