-- Background jobs inside Supabase: the email retry queue (pgmq) and an hourly
-- clean-up (pg_cron). Extensions need the superuser, so this is not a Prisma
-- migration. Safe to run again. From the folder this file is in (PowerShell):
--
--   Get-Content -Raw supabase-jobs.sql | docker exec -i Database psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q
--
-- Without it the app works the same, only an email that fails is not tried again.

SET client_min_messages = warning;

CREATE EXTENSION IF NOT EXISTS pgmq;
SELECT pgmq.create('mail_retry') WHERE NOT EXISTS (SELECT 1 FROM pgmq.meta WHERE queue_name = 'mail_retry') \g /dev/null

-- Only the backend's own role; nothing for the roles the REST API uses.
GRANT USAGE ON SCHEMA pgmq TO security_report;
GRANT SELECT, INSERT, UPDATE, DELETE ON pgmq.q_mail_retry TO security_report;
GRANT USAGE ON SEQUENCE pgmq.q_mail_retry_msg_id_seq TO security_report;

CREATE SCHEMA IF NOT EXISTS jobs;
GRANT USAGE ON SCHEMA jobs TO security_report;

-- What can no longer be used. Never the audit log, reports or files.
CREATE OR REPLACE FUNCTION jobs.clean_up() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  DELETE FROM public."Session" WHERE "expiresAt" < now() AT TIME ZONE 'utc';
  DELETE FROM public."Invite" WHERE "expiresAt" < now() AT TIME ZONE 'utc';
  -- The same 30 days as REQUEST_TTL_MS in the backend's organizations service.
  DELETE FROM public."AccountRequest" WHERE "createdAt" < (now() AT TIME ZONE 'utc') - interval '30 days';
$$;
REVOKE EXECUTE ON FUNCTION jobs.clean_up() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jobs.clean_up() TO security_report;

-- pg_cron runs in the main database only. Hourly, because a job missed while the PC is off is not made up for.
SELECT current_database() = 'postgres' AS main \gset
\if :main
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  SELECT cron.schedule('security-report-clean-up', '7 * * * *', 'SELECT jobs.clean_up()') \g /dev/null
  SELECT cron.schedule('security-report-cron-log', '12 * * * *', $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days'$$) \g /dev/null
\endif
