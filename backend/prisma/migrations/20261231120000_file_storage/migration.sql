-- File bytes move to Supabase Storage, encrypted by the API. storagePath names
-- the object; a row without one still holds its bytes in data.
ALTER TABLE "FileBlob" ALTER COLUMN "data" DROP NOT NULL;
ALTER TABLE "FileBlob" ADD COLUMN "storagePath" TEXT;
ALTER TABLE "FileBlob" ADD CONSTRAINT "FileBlob_has_bytes" CHECK ("data" IS NOT NULL OR "storagePath" IS NOT NULL);
