-- The built-in checklists (OWASP Top 10:2025, API Top 10:2023, PTES recon) are
-- removed: every checklist is now the company's own. Their copies and items go;
-- test cases already applied to engagements are separate rows and stay.
DELETE FROM "ChecklistTemplate" WHERE "builtIn" = true;
ALTER TABLE "ChecklistTemplate" DROP COLUMN "builtIn";
