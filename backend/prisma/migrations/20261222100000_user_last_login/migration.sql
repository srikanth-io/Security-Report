-- AlterTable
ALTER TABLE "User" ADD COLUMN "lastLoginAt" TIMESTAMP(3),
ADD COLUMN "previousLoginAt" TIMESTAMP(3),
ADD COLUMN "previousLoginIp" TEXT,
ADD COLUMN "previousLoginAgent" TEXT;
