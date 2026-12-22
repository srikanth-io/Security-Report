-- Files move from data/ on disk into base64 rows (user decision 2026-12-22).
CREATE TABLE "FileBlob" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileBlob_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Evidence" ALTER COLUMN "filePath" DROP NOT NULL;
ALTER TABLE "Evidence" ADD COLUMN "blobId" TEXT;
CREATE UNIQUE INDEX "Evidence_blobId_key" ON "Evidence"("blobId");
ALTER TABLE "Round" ADD COLUMN "pdfBlobId" TEXT;
ALTER TABLE "User" ADD COLUMN "avatarBlobId" TEXT;
