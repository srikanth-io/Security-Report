-- AlterTable
ALTER TABLE "Engagement" ADD COLUMN     "stage" TEXT NOT NULL DEFAULT 'intake',
ALTER COLUMN "windowStart" DROP NOT NULL,
ALTER COLUMN "windowEnd" DROP NOT NULL;

-- CreateTable
CREATE TABLE "IntakeItem" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "note" TEXT,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true),

    CONSTRAINT "IntakeItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Authorization" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "approvedBy" TEXT NOT NULL,
    "approverRole" TEXT,
    "approvedOn" TIMESTAMP(3) NOT NULL,
    "scope" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "documentId" TEXT,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true),

    CONSTRAINT "Authorization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngagementContact" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "emergency" BOOLEAN NOT NULL DEFAULT false,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true),

    CONSTRAINT "EngagementContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngagementDocument" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "blobId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.org'::text, true),

    CONSTRAINT "EngagementDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IntakeItem_engagementId_idx" ON "IntakeItem"("engagementId");

-- CreateIndex
CREATE INDEX "IntakeItem_organizationId_idx" ON "IntakeItem"("organizationId");

-- CreateIndex
CREATE INDEX "Authorization_engagementId_idx" ON "Authorization"("engagementId");

-- CreateIndex
CREATE INDEX "Authorization_organizationId_idx" ON "Authorization"("organizationId");

-- CreateIndex
CREATE INDEX "EngagementContact_engagementId_idx" ON "EngagementContact"("engagementId");

-- CreateIndex
CREATE INDEX "EngagementContact_organizationId_idx" ON "EngagementContact"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "EngagementDocument_blobId_key" ON "EngagementDocument"("blobId");

-- CreateIndex
CREATE INDEX "EngagementDocument_engagementId_idx" ON "EngagementDocument"("engagementId");

-- CreateIndex
CREATE INDEX "EngagementDocument_organizationId_idx" ON "EngagementDocument"("organizationId");

-- AddForeignKey
ALTER TABLE "IntakeItem" ADD CONSTRAINT "IntakeItem_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeItem" ADD CONSTRAINT "IntakeItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Authorization" ADD CONSTRAINT "Authorization_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Authorization" ADD CONSTRAINT "Authorization_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "EngagementDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Authorization" ADD CONSTRAINT "Authorization_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementContact" ADD CONSTRAINT "EngagementContact_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementContact" ADD CONSTRAINT "EngagementContact_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementDocument" ADD CONSTRAINT "EngagementDocument_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementDocument" ADD CONSTRAINT "EngagementDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing engagements start at the stage their rounds show.
UPDATE "Engagement" e SET "stage" = CASE
  WHEN EXISTS (SELECT 1 FROM "Round" r WHERE r."engagementId" = e."id" AND r."status" = 'draft' AND r."kind" = 'retest') THEN 'retest'
  WHEN EXISTS (SELECT 1 FROM "Round" r WHERE r."engagementId" = e."id" AND r."status" = 'draft') THEN 'testing'
  WHEN EXISTS (SELECT 1 FROM "Round" r WHERE r."engagementId" = e."id") THEN 'issued'
  ELSE 'intake'
END;

-- Row security, as in the companies migration.
ALTER TABLE "IntakeItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "IntakeItem"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "IntakeItem"."engagementId"));

ALTER TABLE "EngagementContact" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "EngagementContact"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "EngagementContact"."engagementId"));

ALTER TABLE "EngagementDocument" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "EngagementDocument"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "EngagementDocument"."engagementId")
    AND EXISTS (SELECT 1 FROM "FileBlob" b WHERE b."id" = "EngagementDocument"."blobId"));

ALTER TABLE "Authorization" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company ON "Authorization"
  USING ("organizationId" = (SELECT current_setting('app.org', true)))
  WITH CHECK ("organizationId" = (SELECT current_setting('app.org', true))
    AND EXISTS (SELECT 1 FROM "Engagement" p WHERE p."id" = "Authorization"."engagementId")
    AND ("documentId" IS NULL OR EXISTS (SELECT 1 FROM "EngagementDocument" d WHERE d."id" = "Authorization"."documentId")));

