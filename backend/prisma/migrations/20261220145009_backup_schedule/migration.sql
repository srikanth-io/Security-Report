-- CreateTable
CREATE TABLE "BackupSchedule" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "frequency" TEXT NOT NULL DEFAULT 'weekly',
    "hour" INTEGER NOT NULL DEFAULT 18,
    "retain" INTEGER NOT NULL DEFAULT 10,
    "autoEnabled" BOOLEAN NOT NULL DEFAULT false,
    "secret" TEXT,
    "lastRunAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "lastError" TEXT,
    "lastFile" TEXT,
    "lastAuto" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BackupSchedule_pkey" PRIMARY KEY ("id")
);
