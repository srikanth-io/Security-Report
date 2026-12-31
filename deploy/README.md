# Server deployment (Docker + Tailscale Funnel, web app on Vercel)

The web app runs on Vercel at https://securityreports.vercel.app. Its `/api/*` requests are forwarded by `middleware.ts` (frontend branch) to this server's public address, set as the Vercel environment variable `API_ORIGIN`.

Two Docker groups on the server PC host the rest. `security-report` (`docker-compose.yml`) is the API (`api`) and Caddy (`web`, which also serves the app). The database, files, sign-in, email queue and live updates are in the `supabase` group (`D:/Security Report Manager/Supabase`), which development uses too: **the live site and development work on the same data.** The API joins Supabase's Docker network and reaches the database through its Connection-Pooler; Supabase itself is published on 127.0.0.1 only. `web` is published only on `127.0.0.1:8080`. Tailscale Funnel gives it a fixed public HTTPS address without a domain or an open router port: `https://srikanth-lap-1.tail3bb3e1.ts.net` (the PC's Tailscale name). With a domain on Cloudflare, the `cloudflare` profile adds a Cloudflare Tunnel (`tunnel`) instead.

## One-time setup
1. On the server PC install Docker Desktop, Git and Tailscale, sign in to Tailscale, and keep the PC awake when plugged in (`powercfg /change standby-timeout-ac 0` and `hibernate-timeout-ac 0`).
   Start on boot: Tailscale runs as a Windows service; `tailscale set --unattended` keeps it (and Funnel) connected before anyone signs in. Docker Desktop starts when the Windows user signs in (Settings > General > Start Docker Desktop when you sign in, or the `Docker Desktop` entry under HKCU\...\Run) and the containers come back by themselves (`restart: unless-stopped`). Docker Desktop does not run before sign-in, so after a reboot someone must sign in to Windows once.
2. Funnel: run `tailscale funnel --bg 8080` once and approve the link it prints (turns on HTTPS and Funnel for the tailnet). It stays on across restarts. `tailscale funnel status` shows the address; `tailscale funnel --https=443 off` stops it.
3. Vercel project `securityreports` > Settings > Environment Variables (Production): `API_ORIGIN` = the Funnel address, `SECURITY_REPORT_PROXY_KEY` = the same key as below. Redeploy after a change.
4. GitHub runner: Settings > Actions > Runners > New self-hosted runner (Windows) on the server PC. Follow its steps, then run it as a service with the label `security-report-deploy`.
5. Settings: copy `env.example` to a folder outside the checkouts, for example `D:/Security Report Manager/Server/live.env`, and fill it in there. The database password and the keys stay on this PC; the old repository secrets `POSTGRES_PASSWORD`, `DATA_DIR`, `SITE_HOST`, `CF_TUNNEL_TOKEN` and `SECURITY_REPORT_PROXY_KEY` are no longer read and can be deleted.
   - The proxy key must be the same value as in Vercel. The web app on Vercel sends each visitor's address with it, so sign-in lockout, rate limits, sessions and the audit log record the visitor, not Vercel.
   - Without `SMTP_URL` and `MAIL_FROM` of a real mail provider the live site sends no email.
   - Passkeys work at one address only. For the live one, add `PASSKEY_HOST=securityreports.vercel.app` and `PASSKEY_ORIGIN=https://securityreports.vercel.app` to `Supabase/.env` and run `docker compose up -d auth` there. Passkeys made on localhost stop working; passwords work at both.
6. Repository variables (Settings > Secrets and variables > Actions > Variables): `LIVE_ENV_FILE` = the full path of that file, then `DEPLOY_ENABLED` = `true`. Until the second is set, pushes only run the checks. The account the runner's service runs as must be able to read the file.
7. The API is public: anyone who finds the Funnel address reaches the sign-in page directly. The app's own sign-in, two-factor and lockout protect it; Never publish port 8000 (Supabase's API-Gateway and Dashboard) or a database port.

## Checks and deploy
- **Checks** (`.github/workflows/ci.yml` on each branch) run on every push and pull request on GitHub's machines: lint, type-check and build every package, unit tests, database migrations and the company isolation test (backend), and a dependency audit. A red check shows the failing step and its error on the commit.
- **Deploy** (`.github/workflows/deploy.yml`) runs after a push to `backend`, or after the frontend checks pass on a push to `frontend`, or by hand (Actions > Deploy > Run workflow). It runs the backend checks first and stops if they fail, then on the server PC checks out both branches, runs `docker compose up -d --build` and waits for `https://<SITE_HOST>/api/auth/getSignupStatus` to answer.
- The accounts are the ones already in the database. On an empty database the first visit opens first-run setup: create the owner account straight after the deploy.

## Local
- Development needs only the Supabase group: `docker compose up -d` in `D:/Security Report Manager/Supabase`.
- `docker compose --env-file D:/path/live.env up -d --build` in `backend/` starts the live site by hand, from a folder holding both checkouts as `backend/` and `frontend/`.

## Backups
Settings > Backup writes an encrypted archive of the whole database and every stored file, all companies included, to `DATA_DIR/backups` on the deploy PC. Copy archives to another machine: a backup on the same disk does not survive the disk. Automatic backups need Windows and do not run in the container, so take them by hand.

Take one before every deploy that contains a new folder in `backend/prisma/migrations`. A deploy applies migrations by itself.

### Restore
This replaces everything in the database.

1. Decrypt the archive (it asks for the passphrase) from the backend checkout:
   ```bash
   pnpm --filter @security-report/api backup:extract "D:/path/security-report-backup-....tar.gz.enc" "D:/restore"
   ```
2. Stop the API and load the dump. The dump creates the schema itself:
   ```bash
   docker exec Database psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -c "GRANT CREATE ON DATABASE postgres TO security_report" -c "DROP SCHEMA public CASCADE"
   docker exec -i -e PGOPTIONS="-c role=security_report" Database psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -1 -q < "D:/restore/db/security-report.sql"
   ```
3. Put the files back into Storage. They are encrypted again with this machine's `FILE_ENCRYPTION_KEY`:
   ```bash
   pnpm --filter @security-report/api backup:restore-files "D:/restore"
   ```
4. Passwords work straight away: each account is linked to Supabase Auth again at its next sign-in. Passkeys are kept
   in Supabase Auth, not in the backup, so on a new machine people add them again.
5. On a new machine, set up the background jobs (email retries and the hourly clean-up), from `Backend/deploy` in PowerShell:
   ```powershell
   Get-Content -Raw supabase-jobs.sql | docker exec -i Database psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q
   ```
6. Start the API: it applies newer migrations and sets up the database role.
7. Delete the decrypted folder. It holds readable client data and the file key.

## Companies
One organization with its people, and the client companies it writes reports for. Owners invite colleagues, and approve account requests, in Settings > People. An invitation is emailed when mail is set up; its link is also shown once to copy.

## Forgot the password
The web reset needs an authenticator or recovery code. For an account without two-factor, set a new password on the deploy PC:

```bash
docker exec -it security-report-api sh /app/backend/deploy/api-start.sh reset-password
```

In local development, run `pnpm --filter @security-report/api account:reset-password` from the backend checkout.
