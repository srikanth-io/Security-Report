/*
  Warnings:

  - Added the required column `method` to the `AuditLog` table without a default value. This is not possible if the table is not empty.
  - Added the required column `path` to the `AuditLog` table without a default value. This is not possible if the table is not empty.
  - Added the required column `statusCode` to the `AuditLog` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorUserId" TEXT,
    "actorUsername" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "diff" TEXT NOT NULL
);
INSERT INTO "new_AuditLog" ("action", "at", "diff", "entity", "entityId", "id") SELECT "action", "at", "diff", "entity", "entityId", "id" FROM "AuditLog";
DROP TABLE "AuditLog";
ALTER TABLE "new_AuditLog" RENAME TO "AuditLog";
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");
CREATE INDEX "AuditLog_actorUserId_idx" ON "AuditLog"("actorUserId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
