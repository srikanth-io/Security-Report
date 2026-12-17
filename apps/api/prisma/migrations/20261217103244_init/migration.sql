-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "shortCode" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Engagement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "clientReference" TEXT NOT NULL,
    "platformOperator" TEXT,
    "preparedBy" TEXT NOT NULL,
    "targetName" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "approach" TEXT NOT NULL,
    "frameworks" TEXT NOT NULL,
    "classification" TEXT NOT NULL,
    "windowStart" DATETIME NOT NULL,
    "windowEnd" DATETIME NOT NULL,
    "testCasesExecuted" INTEGER NOT NULL DEFAULT 0,
    "nextFindingSeq" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Engagement_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScopeAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT,
    "stackNotes" TEXT,
    "order" INTEGER NOT NULL,
    CONSTRAINT "ScopeAsset_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScopeNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    CONSTRAINT "ScopeNote_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ToolUsed" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "use" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ToolUsed_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MethodPhase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL,
    CONSTRAINT "MethodPhase_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TestCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "phaseId" TEXT,
    "owaspRef" TEXT,
    "result" TEXT NOT NULL,
    "findingId" TEXT,
    CONSTRAINT "TestCase_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestCase_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "MethodPhase" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "TestCase_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "Finding" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TestAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "tenant" TEXT,
    "maskedIdentifier" TEXT NOT NULL,
    "notes" TEXT,
    CONSTRAINT "TestAccount_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IncidentLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "description" TEXT NOT NULL,
    "cleanupStatus" TEXT NOT NULL,
    CONSTRAINT "IncidentLog_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Round" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "testedAppVersion" TEXT NOT NULL,
    "reportDate" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "issuedAt" DATETIME,
    "notes" TEXT,
    "pdfPath" TEXT,
    "pdfSha256" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Round_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RoundNarrative" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "roundId" TEXT NOT NULL,
    "executiveSummary" TEXT NOT NULL,
    "riskRating" TEXT NOT NULL,
    "riskPostureText" TEXT NOT NULL,
    "rootCauses" TEXT NOT NULL,
    "businessConsequences" TEXT NOT NULL,
    "strategicRecommendations" TEXT NOT NULL,
    "conclusion" TEXT NOT NULL,
    CONSTRAINT "RoundNarrative_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RoadmapBucket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "roundId" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "timeline" TEXT NOT NULL,
    CONSTRAINT "RoadmapBucket_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RoadmapItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bucketId" TEXT NOT NULL,
    "findingIds" TEXT NOT NULL,
    "actionText" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    CONSTRAINT "RoadmapItem_bucketId_fkey" FOREIGN KEY ("bucketId") REFERENCES "RoadmapBucket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Finding" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "parentId" TEXT,
    "title" TEXT NOT NULL,
    "shortTitle" TEXT,
    "owaspTop10" TEXT,
    "owaspApi" TEXT,
    "cweIds" TEXT,
    "closureCriterion" TEXT,
    "affectedAsset" TEXT,
    "firstSeenRoundId" TEXT NOT NULL,
    CONSTRAINT "Finding_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Finding_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Finding" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Finding_firstSeenRoundId_fkey" FOREIGN KEY ("firstSeenRoundId") REFERENCES "Round" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FindingSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "findingId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "cvssVector" TEXT NOT NULL,
    "cvssScore" REAL NOT NULL,
    "description" TEXT NOT NULL,
    "impact" TEXT,
    "evidenceIntro" TEXT,
    "roundNote" TEXT,
    "expectedResult" TEXT,
    "actualResult" TEXT,
    CONSTRAINT "FindingSnapshot_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "Finding" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FindingSnapshot_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Step" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "snapshotId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "command" TEXT,
    CONSTRAINT "Step_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "FindingSnapshot" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RemediationItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "snapshotId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "priority" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    CONSTRAINT "RemediationItem_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "FindingSnapshot" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "snapshotId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "filePath" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "capturedAt" DATETIME NOT NULL,
    CONSTRAINT "Evidence_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "FindingSnapshot" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FindingLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fromFindingId" TEXT NOT NULL,
    "toFindingId" TEXT NOT NULL,
    CONSTRAINT "FindingLink_fromFindingId_fkey" FOREIGN KEY ("fromFindingId") REFERENCES "Finding" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FindingLink_toFindingId_fkey" FOREIGN KEY ("toFindingId") REFERENCES "Finding" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LibraryFinding" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "impact" TEXT NOT NULL,
    "remediation" TEXT NOT NULL,
    "owaspTop10" TEXT,
    "owaspApi" TEXT,
    "cweIds" TEXT,
    "defaultVector" TEXT
);

-- CreateTable
CREATE TABLE "GlossaryTerm" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "term" TEXT NOT NULL,
    "definition" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Reference" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "url" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "diff" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT,
    "displayName" TEXT,
    "email" TEXT,
    "jobTitle" TEXT,
    "organisation" TEXT,
    "phone" TEXT,
    "timeZone" TEXT,
    "reportSignature" TEXT,
    "avatarPath" TEXT,
    "totpSecret" TEXT,
    "totpEnabledAt" DATETIME
);

-- CreateTable
CREATE TABLE "Passkey" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "credentialId" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME,
    CONSTRAINT "Passkey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RecoveryCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" DATETIME,
    CONSTRAINT "RecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_shortCode_key" ON "Client"("shortCode");

-- CreateIndex
CREATE UNIQUE INDEX "TestCase_engagementId_code_key" ON "TestCase"("engagementId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Round_engagementId_seq_key" ON "Round"("engagementId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "Round_engagementId_label_key" ON "Round"("engagementId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "RoundNarrative_roundId_key" ON "RoundNarrative"("roundId");

-- CreateIndex
CREATE UNIQUE INDEX "RoadmapBucket_roundId_priority_key" ON "RoadmapBucket"("roundId", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "Finding_engagementId_code_key" ON "Finding"("engagementId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "FindingSnapshot_findingId_roundId_key" ON "FindingSnapshot"("findingId", "roundId");

-- CreateIndex
CREATE UNIQUE INDEX "FindingLink_fromFindingId_toFindingId_key" ON "FindingLink"("fromFindingId", "toFindingId");

-- CreateIndex
CREATE UNIQUE INDEX "GlossaryTerm_term_key" ON "GlossaryTerm"("term");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Passkey_credentialId_key" ON "Passkey"("credentialId");
