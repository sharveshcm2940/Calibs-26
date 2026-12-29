-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "EntityType" AS ENUM ('ORGANISATION', 'PUBLIC_REQUEST');

-- CreateEnum
CREATE TYPE "CompanySize" AS ENUM ('UNKNOWN', 'MICRO', 'SMALL', 'MEDIUM', 'LARGE');

-- CreateEnum
CREATE TYPE "PipelineStatus" AS ENUM ('NEW', 'REVIEWING', 'READY', 'CONTACTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "OpportunityType" AS ENUM ('EXISTING_DEMAND', 'POTENTIAL_DEMAND', 'GROWTH_SIGNAL');

-- CreateEnum
CREATE TYPE "SourceKey" AS ENUM ('GOOGLE_PLACES', 'OPENSTREETMAP', 'WEB_SEARCH', 'REDDIT', 'PUBLIC_FORUMS', 'STARTUP_COMMUNITIES', 'LINKEDIN', 'JUSTDIAL', 'COMPANY_WEBSITE', 'MANUAL');

-- CreateEnum
CREATE TYPE "SourceReliability" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "ServiceKey" AS ENUM ('WEBSITE', 'AUTOMATION', 'SEO', 'SAAS');

-- CreateEnum
CREATE TYPE "Provenance" AS ENUM ('LIVE', 'CACHED', 'MANUAL', 'DEMO', 'AI_INFERENCE');

-- CreateEnum
CREATE TYPE "EvidenceKind" AS ENUM ('OBSERVED_FACT', 'RULE_ASSESSMENT', 'AI_ASSESSMENT');

-- CreateEnum
CREATE TYPE "Level" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "FindingStatus" AS ENUM ('OPEN', 'VALIDATED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ScoreBand" AS ENUM ('STRATEGIC', 'HIGH_POTENTIAL', 'QUALIFIED', 'LOW_POTENTIAL', 'NOT_QUALIFIED');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('DISCOVERY', 'BUSINESS_RESEARCH', 'COMPETITOR_ANALYSIS', 'CONTACT_VERIFICATION');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ContactStatus" AS ENUM ('UNVERIFIED', 'INVALID_SYNTAX', 'DOMAIN_NOT_FOUND', 'NO_MAIL_SERVER', 'DOMAIN_ACCEPTS_MAIL', 'CONFIRMED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'MEMBER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Business" (
    "id" UUID NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "entityType" "EntityType" NOT NULL DEFAULT 'ORGANISATION',
    "name" TEXT NOT NULL,
    "industry" TEXT,
    "city" TEXT,
    "country" TEXT,
    "size" "CompanySize" NOT NULL DEFAULT 'UNKNOWN',
    "summary" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "status" "PipelineStatus" NOT NULL DEFAULT 'NEW',
    "opportunityType" "OpportunityType" NOT NULL DEFAULT 'POTENTIAL_DEMAND',
    "estimatedValue" INTEGER,
    "estimatedValueNote" TEXT,
    "score" INTEGER NOT NULL DEFAULT 0,
    "band" "ScoreBand" NOT NULL DEFAULT 'NOT_QUALIFIED',
    "buyingPotential" "Level",
    "researchConfidence" INTEGER NOT NULL DEFAULT 0,
    "primaryService" "ServiceKey",
    "lastResearchedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Business_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessWebsite" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "snapshot" JSONB,
    "provenance" "Provenance" NOT NULL DEFAULT 'LIVE',
    "fetchedAt" TIMESTAMP(3),
    "fetchError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessWebsite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadSource" (
    "id" UUID NOT NULL,
    "key" "SourceKey" NOT NULL,
    "name" TEXT NOT NULL,
    "reliability" "SourceReliability" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscoveryRecord" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "opportunityType" "OpportunityType" NOT NULL,
    "evidenceText" TEXT NOT NULL,
    "classification" TEXT NOT NULL,
    "requestedService" "ServiceKey",
    "mentionsBudget" BOOLEAN NOT NULL DEFAULT false,
    "mentionsUrgency" BOOLEAN NOT NULL DEFAULT false,
    "reliability" "SourceReliability" NOT NULL,
    "provenance" "Provenance" NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoveryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchReport" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "jobId" UUID,
    "provider" TEXT NOT NULL,
    "provenance" "Provenance" NOT NULL,
    "summary" TEXT NOT NULL,
    "limitations" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Competitor" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "snapshot" JSONB,
    "provenance" "Provenance" NOT NULL DEFAULT 'LIVE',
    "fetchedAt" TIMESTAMP(3),
    "fetchError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Competitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitorAnalysis" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provenance" "Provenance" NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitorAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "kind" "EvidenceKind" NOT NULL,
    "statement" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "provenance" "Provenance" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PainPoint" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "observation" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "impact" TEXT NOT NULL,
    "improvement" TEXT NOT NULL,
    "confidence" "Level" NOT NULL,
    "severity" "Level" NOT NULL,
    "service" "ServiceKey" NOT NULL,
    "status" "FindingStatus" NOT NULL DEFAULT 'OPEN',
    "kind" "EvidenceKind" NOT NULL DEFAULT 'RULE_ASSESSMENT',
    "provenance" "Provenance" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PainPoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionMaker" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "profileUrl" TEXT,
    "background" TEXT,
    "interests" TEXT,
    "announcements" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "provenance" "Provenance" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DecisionMaker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactVerification" (
    "id" UUID NOT NULL,
    "decisionMakerId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "status" "ContactStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "syntaxValid" BOOLEAN,
    "domainResolves" BOOLEAN,
    "mxHosts" TEXT[],
    "detail" TEXT,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpportunityScore" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "total" INTEGER NOT NULL,
    "band" "ScoreBand" NOT NULL,
    "buyingPotential" "Level",
    "buyingPotentialReason" TEXT NOT NULL,
    "researchConfidence" INTEGER NOT NULL,
    "researchConfidenceReasons" TEXT[],
    "engineVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpportunityScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoreComponent" (
    "id" UUID NOT NULL,
    "scoreId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "maxPoints" INTEGER NOT NULL,
    "reasons" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScoreComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolutionRecommendation" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "kind" "EvidenceKind" NOT NULL DEFAULT 'RULE_ASSESSMENT',
    "provenance" "Provenance" NOT NULL,
    "primaryService" "ServiceKey" NOT NULL,
    "problem" TEXT NOT NULL,
    "problemConfidence" "Level" NOT NULL,
    "whyItFits" TEXT NOT NULL,
    "additionalServices" JSONB NOT NULL,
    "relevantRole" TEXT NOT NULL,
    "roleReason" TEXT NOT NULL,
    "outreachAngle" TEXT NOT NULL,
    "nextAction" TEXT NOT NULL,
    "serviceWeights" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SolutionRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchJob" (
    "id" UUID NOT NULL,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "title" TEXT NOT NULL,
    "businessId" UUID,
    "userId" UUID,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "payload" JSONB NOT NULL,
    "result" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "activeKey" TEXT,
    "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "businessId" UUID,
    "action" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "isError" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_EvidenceToPainPoint" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_EvidenceToPainPoint_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "Business_isDemo_score_idx" ON "Business"("isDemo", "score" DESC);

-- CreateIndex
CREATE INDEX "Business_isDemo_createdAt_idx" ON "Business"("isDemo", "createdAt");

-- CreateIndex
CREATE INDEX "Business_industry_idx" ON "Business"("industry");

-- CreateIndex
CREATE INDEX "Business_city_idx" ON "Business"("city");

-- CreateIndex
CREATE INDEX "Business_primaryService_idx" ON "Business"("primaryService");

-- CreateIndex
CREATE UNIQUE INDEX "Business_dedupeKey_isDemo_key" ON "Business"("dedupeKey", "isDemo");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessWebsite_businessId_key" ON "BusinessWebsite"("businessId");

-- CreateIndex
CREATE INDEX "BusinessWebsite_domain_idx" ON "BusinessWebsite"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "LeadSource_key_key" ON "LeadSource"("key");

-- CreateIndex
CREATE INDEX "DiscoveryRecord_discoveredAt_idx" ON "DiscoveryRecord"("discoveredAt");

-- CreateIndex
CREATE INDEX "DiscoveryRecord_opportunityType_idx" ON "DiscoveryRecord"("opportunityType");

-- CreateIndex
CREATE UNIQUE INDEX "DiscoveryRecord_businessId_sourceUrl_key" ON "DiscoveryRecord"("businessId", "sourceUrl");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchReport_jobId_key" ON "ResearchReport"("jobId");

-- CreateIndex
CREATE INDEX "ResearchReport_businessId_createdAt_idx" ON "ResearchReport"("businessId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Competitor_businessId_domain_key" ON "Competitor"("businessId", "domain");

-- CreateIndex
CREATE INDEX "CompetitorAnalysis_businessId_createdAt_idx" ON "CompetitorAnalysis"("businessId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Evidence_businessId_key_key" ON "Evidence"("businessId", "key");

-- CreateIndex
CREATE INDEX "PainPoint_service_idx" ON "PainPoint"("service");

-- CreateIndex
CREATE INDEX "PainPoint_confidence_idx" ON "PainPoint"("confidence");

-- CreateIndex
CREATE UNIQUE INDEX "PainPoint_businessId_ruleKey_key" ON "PainPoint"("businessId", "ruleKey");

-- CreateIndex
CREATE UNIQUE INDEX "DecisionMaker_businessId_nameKey_key" ON "DecisionMaker"("businessId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "ContactVerification_decisionMakerId_email_key" ON "ContactVerification"("decisionMakerId", "email");

-- CreateIndex
CREATE INDEX "OpportunityScore_businessId_createdAt_idx" ON "OpportunityScore"("businessId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreComponent_scoreId_key_key" ON "ScoreComponent"("scoreId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "SolutionRecommendation_businessId_key" ON "SolutionRecommendation"("businessId");

-- CreateIndex
CREATE INDEX "SolutionRecommendation_primaryService_idx" ON "SolutionRecommendation"("primaryService");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchJob_activeKey_key" ON "ResearchJob"("activeKey");

-- CreateIndex
CREATE INDEX "ResearchJob_status_runAfter_idx" ON "ResearchJob"("status", "runAfter");

-- CreateIndex
CREATE INDEX "ResearchJob_createdAt_idx" ON "ResearchJob"("createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_businessId_createdAt_idx" ON "ActivityLog"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "_EvidenceToPainPoint_B_index" ON "_EvidenceToPainPoint"("B");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessWebsite" ADD CONSTRAINT "BusinessWebsite_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoveryRecord" ADD CONSTRAINT "DiscoveryRecord_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoveryRecord" ADD CONSTRAINT "DiscoveryRecord_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LeadSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchReport" ADD CONSTRAINT "ResearchReport_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competitor" ADD CONSTRAINT "Competitor_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitorAnalysis" ADD CONSTRAINT "CompetitorAnalysis_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PainPoint" ADD CONSTRAINT "PainPoint_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionMaker" ADD CONSTRAINT "DecisionMaker_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactVerification" ADD CONSTRAINT "ContactVerification_decisionMakerId_fkey" FOREIGN KEY ("decisionMakerId") REFERENCES "DecisionMaker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityScore" ADD CONSTRAINT "OpportunityScore_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreComponent" ADD CONSTRAINT "ScoreComponent_scoreId_fkey" FOREIGN KEY ("scoreId") REFERENCES "OpportunityScore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolutionRecommendation" ADD CONSTRAINT "SolutionRecommendation_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchJob" ADD CONSTRAINT "ResearchJob_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchJob" ADD CONSTRAINT "ResearchJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EvidenceToPainPoint" ADD CONSTRAINT "_EvidenceToPainPoint_A_fkey" FOREIGN KEY ("A") REFERENCES "Evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EvidenceToPainPoint" ADD CONSTRAINT "_EvidenceToPainPoint_B_fkey" FOREIGN KEY ("B") REFERENCES "PainPoint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
