-- Companies: every row of customer data belongs to one organization, and the
-- database itself keeps them apart with row-level security.

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isHost" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- One company runs this instance. The index also stops two first-run sign-ups
-- at the same moment from both succeeding.
CREATE UNIQUE INDEX "Organization_one_host" ON "Organization"("isHost") WHERE "isHost";

-- Data that is already here goes to one company. app.org then fills the new
-- columns below: their default is that setting.
INSERT INTO "Organization" ("id", "name", "isHost")
SELECT 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
       COALESCE((SELECT NULLIF(btrim("organisation"), '') FROM "User" WHERE "organisation" IS NOT NULL LIMIT 1), 'My company'),
       true
WHERE EXISTS (SELECT 1 FROM "User")
   OR EXISTS (SELECT 1 FROM "Client")
   OR EXISTS (SELECT 1 FROM "Engagement")
   OR EXISTS (SELECT 1 FROM "ScopeAsset")
   OR EXISTS (SELECT 1 FROM "ScopeNote")
   OR EXISTS (SELECT 1 FROM "ToolUsed")
   OR EXISTS (SELECT 1 FROM "MethodPhase")
   OR EXISTS (SELECT 1 FROM "TestCase")
   OR EXISTS (SELECT 1 FROM "TestAccount")
   OR EXISTS (SELECT 1 FROM "IncidentLog")
   OR EXISTS (SELECT 1 FROM "Round")
   OR EXISTS (SELECT 1 FROM "RoundNarrative")
   OR EXISTS (SELECT 1 FROM "RoadmapBucket")
   OR EXISTS (SELECT 1 FROM "RoadmapItem")
   OR EXISTS (SELECT 1 FROM "Finding")
   OR EXISTS (SELECT 1 FROM "FindingSnapshot")
   OR EXISTS (SELECT 1 FROM "Step")
   OR EXISTS (SELECT 1 FROM "RemediationItem")
   OR EXISTS (SELECT 1 FROM "Evidence")
   OR EXISTS (SELECT 1 FROM "FindingLink")
   OR EXISTS (SELECT 1 FROM "LibraryFinding")
   OR EXISTS (SELECT 1 FROM "GlossaryTerm")
   OR EXISTS (SELECT 1 FROM "Reference")
   OR EXISTS (SELECT 1 FROM "EnumItem")
   OR EXISTS (SELECT 1 FROM "EnumRun")
   OR EXISTS (SELECT 1 FROM "ChecklistTemplate")
   OR EXISTS (SELECT 1 FROM "ChecklistItem")
   OR EXISTS (SELECT 1 FROM "AppSetting")
   OR EXISTS (SELECT 1 FROM "FileBlob");
SELECT set_config('app.org', COALESCE((SELECT "id" FROM "Organization"), ''), false);

-- DropIndex
DROP INDEX "Client_shortCode_key";

-- DropIndex
DROP INDEX "GlossaryTerm_term_key";

-- DropIndex
DROP INDEX "ChecklistTemplate_name_key";

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "Engagement" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "ScopeAsset" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "ScopeNote" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "ToolUsed" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "MethodPhase" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "TestCase" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "TestAccount" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "IncidentLog" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "Round" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "RoundNarrative" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "RoadmapBucket" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "RoadmapItem" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "Finding" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "FindingSnapshot" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "Step" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "RemediationItem" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "Evidence" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "FindingLink" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "LibraryFinding" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "GlossaryTerm" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "Reference" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "organizationId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true),
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'owner';

-- AlterTable
ALTER TABLE "EnumItem" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "EnumRun" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "ChecklistTemplate" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "ChecklistItem" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);

-- AlterTable
ALTER TABLE "AppSetting" DROP CONSTRAINT "AppSetting_pkey",
ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true),
ADD CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("organizationId", "key");

-- AlterTable
ALTER TABLE "FileBlob" ADD COLUMN     "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true);


-- CreateTable
CREATE TABLE "Invite" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "organizationId" TEXT,
    "companyName" TEXT,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Invite_tokenHash_key" ON "Invite"("tokenHash");

-- CreateIndex
CREATE INDEX "Invite_organizationId_idx" ON "Invite"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Client_organizationId_shortCode_key" ON "Client"("organizationId", "shortCode");

-- CreateIndex
CREATE INDEX "Engagement_clientId_idx" ON "Engagement"("clientId");

-- CreateIndex
CREATE INDEX "Engagement_organizationId_idx" ON "Engagement"("organizationId");

-- CreateIndex
CREATE INDEX "ScopeAsset_engagementId_idx" ON "ScopeAsset"("engagementId");

-- CreateIndex
CREATE INDEX "ScopeAsset_organizationId_idx" ON "ScopeAsset"("organizationId");

-- CreateIndex
CREATE INDEX "ScopeNote_engagementId_idx" ON "ScopeNote"("engagementId");

-- CreateIndex
CREATE INDEX "ScopeNote_organizationId_idx" ON "ScopeNote"("organizationId");

-- CreateIndex
CREATE INDEX "ToolUsed_engagementId_idx" ON "ToolUsed"("engagementId");

-- CreateIndex
CREATE INDEX "ToolUsed_organizationId_idx" ON "ToolUsed"("organizationId");

-- CreateIndex
CREATE INDEX "MethodPhase_engagementId_idx" ON "MethodPhase"("engagementId");

-- CreateIndex
CREATE INDEX "MethodPhase_organizationId_idx" ON "MethodPhase"("organizationId");

-- CreateIndex
CREATE INDEX "TestCase_phaseId_idx" ON "TestCase"("phaseId");

-- CreateIndex
CREATE INDEX "TestCase_findingId_idx" ON "TestCase"("findingId");

-- CreateIndex
CREATE INDEX "TestCase_organizationId_idx" ON "TestCase"("organizationId");

-- CreateIndex
CREATE INDEX "TestAccount_engagementId_idx" ON "TestAccount"("engagementId");

-- CreateIndex
CREATE INDEX "TestAccount_organizationId_idx" ON "TestAccount"("organizationId");

-- CreateIndex
CREATE INDEX "IncidentLog_engagementId_idx" ON "IncidentLog"("engagementId");

-- CreateIndex
CREATE INDEX "IncidentLog_organizationId_idx" ON "IncidentLog"("organizationId");

-- CreateIndex
CREATE INDEX "Round_organizationId_idx" ON "Round"("organizationId");

-- CreateIndex
CREATE INDEX "RoundNarrative_organizationId_idx" ON "RoundNarrative"("organizationId");

-- CreateIndex
CREATE INDEX "RoadmapBucket_organizationId_idx" ON "RoadmapBucket"("organizationId");

-- CreateIndex
CREATE INDEX "RoadmapItem_bucketId_idx" ON "RoadmapItem"("bucketId");

-- CreateIndex
CREATE INDEX "RoadmapItem_organizationId_idx" ON "RoadmapItem"("organizationId");

-- CreateIndex
CREATE INDEX "Finding_parentId_idx" ON "Finding"("parentId");

-- CreateIndex
CREATE INDEX "Finding_firstSeenRoundId_idx" ON "Finding"("firstSeenRoundId");

-- CreateIndex
CREATE INDEX "Finding_organizationId_idx" ON "Finding"("organizationId");

-- CreateIndex
CREATE INDEX "FindingSnapshot_roundId_idx" ON "FindingSnapshot"("roundId");

-- CreateIndex
CREATE INDEX "FindingSnapshot_organizationId_idx" ON "FindingSnapshot"("organizationId");

-- CreateIndex
CREATE INDEX "Step_snapshotId_idx" ON "Step"("snapshotId");

-- CreateIndex
CREATE INDEX "Step_organizationId_idx" ON "Step"("organizationId");

-- CreateIndex
CREATE INDEX "RemediationItem_snapshotId_idx" ON "RemediationItem"("snapshotId");

-- CreateIndex
CREATE INDEX "RemediationItem_organizationId_idx" ON "RemediationItem"("organizationId");

-- CreateIndex
CREATE INDEX "Evidence_snapshotId_idx" ON "Evidence"("snapshotId");

-- CreateIndex
CREATE INDEX "Evidence_organizationId_idx" ON "Evidence"("organizationId");

-- CreateIndex
CREATE INDEX "FindingLink_toFindingId_idx" ON "FindingLink"("toFindingId");

-- CreateIndex
CREATE INDEX "FindingLink_organizationId_idx" ON "FindingLink"("organizationId");

-- CreateIndex
CREATE INDEX "LibraryFinding_organizationId_idx" ON "LibraryFinding"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "GlossaryTerm_organizationId_term_key" ON "GlossaryTerm"("organizationId", "term");

-- CreateIndex
CREATE INDEX "Reference_organizationId_idx" ON "Reference"("organizationId");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_at_idx" ON "AuditLog"("organizationId", "at");

-- CreateIndex
UPDATE "User" SET "email" = lower(btrim("email")) WHERE "email" IS NOT NULL;
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE INDEX "Passkey_userId_idx" ON "Passkey"("userId");

-- CreateIndex
CREATE INDEX "RecoveryCode_userId_idx" ON "RecoveryCode"("userId");

-- CreateIndex
CREATE INDEX "EnumItem_organizationId_idx" ON "EnumItem"("organizationId");

-- CreateIndex
CREATE INDEX "EnumRun_organizationId_idx" ON "EnumRun"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistTemplate_organizationId_name_key" ON "ChecklistTemplate"("organizationId", "name");

-- CreateIndex
CREATE INDEX "ChecklistItem_organizationId_idx" ON "ChecklistItem"("organizationId");

-- CreateIndex
CREATE INDEX "FileBlob_organizationId_idx" ON "FileBlob"("organizationId");

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Engagement" ADD CONSTRAINT "Engagement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScopeAsset" ADD CONSTRAINT "ScopeAsset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScopeNote" ADD CONSTRAINT "ScopeNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolUsed" ADD CONSTRAINT "ToolUsed_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MethodPhase" ADD CONSTRAINT "MethodPhase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestCase" ADD CONSTRAINT "TestCase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestAccount" ADD CONSTRAINT "TestAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentLog" ADD CONSTRAINT "IncidentLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundNarrative" ADD CONSTRAINT "RoundNarrative_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapBucket" ADD CONSTRAINT "RoadmapBucket_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapItem" ADD CONSTRAINT "RoadmapItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FindingSnapshot" ADD CONSTRAINT "FindingSnapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Step" ADD CONSTRAINT "Step_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RemediationItem" ADD CONSTRAINT "RemediationItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FindingLink" ADD CONSTRAINT "FindingLink_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFinding" ADD CONSTRAINT "LibraryFinding_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GlossaryTerm" ADD CONSTRAINT "GlossaryTerm_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reference" ADD CONSTRAINT "Reference_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnumItem" ADD CONSTRAINT "EnumItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnumRun" ADD CONSTRAINT "EnumRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistTemplate" ADD CONSTRAINT "ChecklistTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppSetting" ADD CONSTRAINT "AppSetting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FileBlob" ADD CONSTRAINT "FileBlob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "User" ALTER COLUMN "organizationId" DROP DEFAULT;
UPDATE "AuditLog" SET "organizationId" = (SELECT "id" FROM "Organization") WHERE "actorUserId" IS NOT NULL;
SELECT set_config('app.org', '', false);

-- ---------------------------------------------------------------- row security
-- The app runs company queries as the role vapt_app (created at startup), which
-- these policies bind. The table owner, used for sign-in, migrations and
-- backups, is not bound. WITH CHECK also refuses a row that points at another
-- company's record.

-- A policy may not read its own table, so the parent check goes through a function.
CREATE FUNCTION finding_in_company(finding_id text) RETURNS boolean
LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM "Finding" WHERE "id" = finding_id);
END $$;

ALTER TABLE "Client" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Client"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));

ALTER TABLE "Engagement" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Engagement"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Client" p WHERE p."id" = "Engagement"."clientId"));

ALTER TABLE "ScopeAsset" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "ScopeAsset"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "ScopeAsset"."engagementId"));

ALTER TABLE "ScopeNote" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "ScopeNote"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "ScopeNote"."engagementId"));

ALTER TABLE "ToolUsed" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "ToolUsed"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "ToolUsed"."engagementId"));

ALTER TABLE "MethodPhase" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "MethodPhase"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "MethodPhase"."engagementId"));

ALTER TABLE "TestCase" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "TestCase"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "TestCase"."engagementId")
    AND ("phaseId" IS NULL OR EXISTS (SELECT 1 FROM "MethodPhase" p WHERE p."id" = "TestCase"."phaseId"))
    AND ("findingId" IS NULL OR EXISTS (SELECT 1 FROM "Finding" p WHERE p."id" = "TestCase"."findingId")));

ALTER TABLE "TestAccount" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "TestAccount"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "TestAccount"."engagementId"));

ALTER TABLE "IncidentLog" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "IncidentLog"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "IncidentLog"."engagementId"));

ALTER TABLE "Round" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Round"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "Round"."engagementId")
    AND ("pdfBlobId" IS NULL OR EXISTS (SELECT 1 FROM "FileBlob" p WHERE p."id" = "Round"."pdfBlobId")));

ALTER TABLE "RoundNarrative" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "RoundNarrative"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Round" p WHERE p."id" = "RoundNarrative"."roundId"));

ALTER TABLE "RoadmapBucket" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "RoadmapBucket"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Round" p WHERE p."id" = "RoadmapBucket"."roundId"));

ALTER TABLE "RoadmapItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "RoadmapItem"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "RoadmapBucket" p WHERE p."id" = "RoadmapItem"."bucketId"));

ALTER TABLE "Finding" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Finding"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "Finding"."engagementId")
    AND EXISTS (SELECT 1 FROM "Round" p WHERE p."id" = "Finding"."firstSeenRoundId")
    AND ("parentId" IS NULL OR finding_in_company("parentId")));

ALTER TABLE "FindingSnapshot" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "FindingSnapshot"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Finding" p WHERE p."id" = "FindingSnapshot"."findingId")
    AND EXISTS (SELECT 1 FROM "Round" p WHERE p."id" = "FindingSnapshot"."roundId"));

ALTER TABLE "Step" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Step"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "FindingSnapshot" p WHERE p."id" = "Step"."snapshotId"));

ALTER TABLE "RemediationItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "RemediationItem"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "FindingSnapshot" p WHERE p."id" = "RemediationItem"."snapshotId"));

ALTER TABLE "Evidence" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Evidence"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "FindingSnapshot" p WHERE p."id" = "Evidence"."snapshotId")
    AND ("blobId" IS NULL OR EXISTS (SELECT 1 FROM "FileBlob" p WHERE p."id" = "Evidence"."blobId")));

ALTER TABLE "FindingLink" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "FindingLink"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Finding" p WHERE p."id" = "FindingLink"."fromFindingId")
    AND EXISTS (SELECT 1 FROM "Finding" p WHERE p."id" = "FindingLink"."toFindingId"));

ALTER TABLE "LibraryFinding" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "LibraryFinding"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));

ALTER TABLE "GlossaryTerm" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "GlossaryTerm"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));

ALTER TABLE "Reference" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Reference"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));

ALTER TABLE "EnumItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "EnumItem"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "EnumItem"."engagementId"));

ALTER TABLE "EnumRun" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "EnumRun"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "EnumRun"."engagementId"));

ALTER TABLE "ChecklistTemplate" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "ChecklistTemplate"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));

ALTER TABLE "ChecklistItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "ChecklistItem"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "ChecklistTemplate" p WHERE p."id" = "ChecklistItem"."templateId"));

ALTER TABLE "AppSetting" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "AppSetting"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));

ALTER TABLE "FileBlob" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "FileBlob"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true)));
