-- Client contacts and notes (client detail screen) and the theme saved on the account.
-- Only new, optional columns: nothing existing changes.
ALTER TABLE "Client" ADD COLUMN "contacts" TEXT;
ALTER TABLE "Client" ADD COLUMN "notes" TEXT;
ALTER TABLE "User" ADD COLUMN "theme" TEXT;
