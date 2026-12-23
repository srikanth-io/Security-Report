# Server deployment (Docker + Cloudflare Tunnel)

One Docker stack on the server PC builds and hosts everything: Postgres (`db`), the API (`api`), the web app behind Caddy (`web`) and a Cloudflare Tunnel (`tunnel`). The tunnel makes an outbound connection to Cloudflare, so the site is reachable online on your domain over HTTPS without opening any router port; nothing in the stack is published on the PC's network. The web app and the API share the one host name: `https://<domain>/` serves the app and `https://<domain>/api/` the API.

## One-time setup
1. On the server PC install Docker Desktop and Git, and keep the PC awake (Power settings: never sleep when plugged in).
2. Domain: add it to a Cloudflare account (free plan is enough) and point its name servers at Cloudflare.
3. Tunnel: Cloudflare dashboard > Zero Trust > Networks > Tunnels > Create a tunnel (type Cloudflared). Copy the token from its install command. Under Public Hostnames add your host name (for example `report.example.com`) with service `HTTP` and URL `web:80`.
4. GitHub runner: Settings > Actions > Runners > New self-hosted runner (Windows) on the server PC. Follow its steps, then run it as a service with the label `vapt-deploy`.
5. Repository secrets (Settings > Secrets and variables > Actions > Secrets):
   - `POSTGRES_PASSWORD`: a long random password for the database
   - `DATA_DIR`: folder for backups on the PC, for example `D:/Security Report Manager/Database`
   - `SITE_HOST`: the public host name from step 3 (passkeys are tied to it)
   - `CF_TUNNEL_TOKEN`: the tunnel token from step 3
   - `VAPT_PROXY_KEY`: a random hex key of 32+ characters (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Put the same value in the Vercel project's environment variable `VAPT_PROXY_KEY`: the web app on Vercel sends each visitor's address with it, so sign-in lockout, rate limits, sessions and the audit log record the visitor, not Vercel. Without it every Vercel request counts as one address.
6. Repository variable (same page > Variables): `DEPLOY_ENABLED` = `true`. Until it is set, pushes only run the checks.
7. Recommended, because the site is now public: in Cloudflare Zero Trust > Access, add an application for the host name so only your people can reach the sign-in page (email one-time code or your identity provider). The app's own sign-in, two-factor and lockout stay on behind it.

## Checks and deploy
- **Checks** (`.github/workflows/ci.yml` on each branch) run on every push and pull request on GitHub's machines: lint, type-check and build every package, unit tests, database migrations and the company isolation test (backend), and a dependency audit. A red check shows the failing step and its error on the commit.
- **Deploy** (`.github/workflows/deploy.yml`) runs after a push to `backend`, or after the frontend checks pass on a push to `frontend`, or by hand (Actions > Deploy > Run workflow). It runs the backend checks first and stops if they fail, then on the server PC checks out both branches, runs `docker compose --profile prod up -d --build` and waits for `https://<SITE_HOST>/api/auth/getSignupStatus` to answer through the tunnel.
- The first visit to the site opens first-run setup: create the owner account there straight after the first deploy.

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
