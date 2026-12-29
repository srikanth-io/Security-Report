# Server deployment (Docker + Tailscale Funnel, web app on Vercel)

The web app runs on Vercel at https://securityreports.vercel.app. Its `/api/*` requests are forwarded by `middleware.ts` (frontend branch) to this server's public address, set as the Vercel environment variable `API_ORIGIN`.

One Docker stack on the server PC builds and hosts the rest: Postgres (`db`), the API (`api`) and Caddy (`web`, which also serves the app). `web` is published only on `127.0.0.1:8080`. Tailscale Funnel gives it a fixed public HTTPS address without a domain or an open router port: `https://srikanth-lap-1.tail3bb3e1.ts.net` (the PC's Tailscale name). With a domain on Cloudflare, the `cloudflare` profile adds a Cloudflare Tunnel (`tunnel`) instead.

## One-time setup
1. On the server PC install Docker Desktop, Git and Tailscale, sign in to Tailscale, and keep the PC awake when plugged in (`powercfg /change standby-timeout-ac 0` and `hibernate-timeout-ac 0`).
   Start on boot: Tailscale runs as a Windows service; `tailscale set --unattended` keeps it (and Funnel) connected before anyone signs in. Docker Desktop starts when the Windows user signs in (Settings > General > Start Docker Desktop when you sign in, or the `Docker Desktop` entry under HKCU\...\Run) and the containers come back by themselves (`restart: unless-stopped`). Docker Desktop does not run before sign-in, so after a reboot someone must sign in to Windows once.
2. Funnel: run `tailscale funnel --bg 8080` once and approve the link it prints (turns on HTTPS and Funnel for the tailnet). It stays on across restarts. `tailscale funnel status` shows the address; `tailscale funnel --https=443 off` stops it.
3. Vercel project `securityreports` > Settings > Environment Variables (Production): `API_ORIGIN` = the Funnel address, `VAPT_PROXY_KEY` = the same key as below. Redeploy after a change.
4. GitHub runner: Settings > Actions > Runners > New self-hosted runner (Windows) on the server PC. Follow its steps, then run it as a service with the label `vapt-deploy`.
5. Repository secrets (Settings > Secrets and variables > Actions > Secrets):
   - `POSTGRES_PASSWORD`: a long random password for the database
   - `DATA_DIR`: folder for backups on the PC, for example `D:/Security Report Manager/Server/data`
   - `SITE_HOST`: `securityreports.vercel.app` (the address in the browser; passkeys are tied to it)
   - `VAPT_PROXY_KEY`: a random hex key of 32+ characters (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), the same value as in Vercel. The web app on Vercel sends each visitor's address with it, so sign-in lockout, rate limits, sessions and the audit log record the visitor, not Vercel.
   - `CF_TUNNEL_TOKEN`: only with a Cloudflare domain; when set, the deploy also starts the tunnel.
6. Repository variable (same page > Variables): `DEPLOY_ENABLED` = `true`. Until it is set, pushes only run the checks.
7. The API is public: anyone who finds the Funnel address reaches the sign-in page directly. The app's own sign-in, two-factor and lockout protect it; create the owner account straight away (first-run setup is open until then).

## Checks and deploy
- **Checks** (`.github/workflows/ci.yml` on each branch) run on every push and pull request on GitHub's machines: lint, type-check and build every package, unit tests, database migrations and the company isolation test (backend), and a dependency audit. A red check shows the failing step and its error on the commit.
- **Deploy** (`.github/workflows/deploy.yml`) runs after a push to `backend`, or after the frontend checks pass on a push to `frontend`, or by hand (Actions > Deploy > Run workflow). It runs the backend checks first and stops if they fail, then on the server PC checks out both branches, runs `docker compose --profile prod up -d --build` and waits for `https://<SITE_HOST>/api/auth/getSignupStatus` to answer.
- The first visit to the site opens first-run setup: create the owner account there straight after the first deploy.

## Alternative: Render + Supabase (serverless-free, no home server)

Instead of the Docker stack on a home PC, the backend can run on **Render** (a managed container host) with the database on **Supabase** (managed Postgres). The frontend stays on Vercel. This needs no always-on PC and no Tailscale. Config lives in `render.yaml` and `deploy/render.Dockerfile` / `deploy/render-start.sh`.

Why not Google Cloud Run: it scales to zero with an ephemeral disk and is not meant to hold a database, so a single container with its own Postgres would lose data. Render runs an always-reachable container (free tier sleeps when idle, ~1-min cold start, 512 MB RAM — large report PDFs can be tight), and the database lives in Supabase, not the container.

1. **Supabase**: create a project. Project settings > Database > Connection string > **Session pooler** (host `...pooler.supabase.com`, port **5432**). Use that as `DATABASE_URL`. Do **not** use the Transaction pooler (6543): the app sets a per-transaction role and creates the `vapt_app` role for row-level security, which needs session-mode features. The pooler user is `postgres`, which can `CREATE ROLE`; the app creates `vapt_app` on first start.
2. **Render**: New > Blueprint, connect the GitHub repo, pick the `backend` branch (it reads `render.yaml`). Fill the secret env vars it leaves blank:
   - `DATABASE_URL`: the Supabase Session pooler string.
   - `VAPT_PROXY_KEY`: a 32+ char hex key (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), the **same value** as in Vercel.
   - `RESEND_API_KEY` + `MAIL_FROM`: for invite/password-change email (optional — blank disables mail; invites still show a copyable link).
   - `APP_URL` and `SITE_HOST` default to `https://securityreports.vercel.app` / `securityreports.vercel.app`; change them if the frontend URL differs. `SITE_HOST` must match the browser host for passkeys.
   The first deploy builds the Docker image (installs Chrome for the renderer) and runs `prisma migrate deploy` against Supabase on start.
3. **Vercel** project `securityreports` > env vars (Production): `API_ORIGIN` = the Render service URL (`https://vapt-api-xxxx.onrender.com`), `VAPT_PROXY_KEY` = the same key as on Render. Redeploy. The middleware forwards `/api/*` to Render and passes the visitor's address in `X-Vapt-Client-Ip`; the API reads it (via `VAPT_PROXY_KEY`) so rate limits, lockout and the audit log key on the visitor, not Vercel — the same job the Caddyfile does in the Docker stack.
4. First visit opens first-run setup: create the owner account straight away.

Backups on Render free are ephemeral (no persistent disk): create one from Settings > Backup and download it; it will not survive a restart. Run migrations are applied automatically on each deploy, same as the Docker stack.

## Local
- `docker compose up -d` starts only Postgres for development.
- `docker compose --profile prod up -d --build` runs the whole stack by hand from a folder holding both checkouts as `backend/` and `frontend/`, using a `.env` file (see `env.example`).

## Backups
Settings > Backup writes an encrypted archive of the whole database, every company included, to `DATA_DIR/backups` on the deploy PC. Copy archives to another machine: a backup on the same disk does not survive the disk. Automatic backups need Windows and do not run in the container, so take them by hand.

Take one before every deploy that contains a new folder in `backend/prisma/migrations`. A deploy applies migrations by itself.

### Restore
This replaces everything in the database.

1. Decrypt the archive (it asks for the passphrase) from the backend checkout:
   ```bash
   pnpm --filter @vapt/api backup:extract "D:/path/vapt-backup-....tar.gz.enc" "D:/restore"
   ```
2. Stop the API and load the dump into an empty schema:
   ```bash
   docker stop vapt-api
   docker exec supabase-db psql -U vapt -d vapt -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
   docker exec -i supabase-db psql -U vapt -d vapt -v ON_ERROR_STOP=1 -1 -q < "D:/restore/db/vapt.sql"
   docker start vapt-api
   ```
   The start applies newer migrations and sets up the database role.
3. Delete the decrypted folder.

## Companies
The first account owns the host company. Its owners invite other companies in Settings > Companies; every owner invites colleagues in Settings > People. Invitation links are shown once and are sent by you: the app sends no email.

## Forgot the password
The web reset needs an authenticator or recovery code. For an account without two-factor, set a new password on the deploy PC:

```bash
docker exec -it vapt-api sh /app/backend/deploy/api-start.sh reset-password
```

In local development, run `pnpm --filter @vapt/api account:reset-password` from the backend checkout.
