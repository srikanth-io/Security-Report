# Private deployment (Tailscale only)

Runs on the deploy PC with Docker Desktop and Tailscale. The app is reachable only from devices on your tailnet.

## One-time setup on the PC
1. Install Docker Desktop, Git and Tailscale. Keep the PC awake (Power settings: never sleep when plugged in).
2. Run `tailscale ip -4` and note the `100.x.y.z` address.
3. In GitHub: Settings > Actions > Runners > New self-hosted runner (Windows). Follow its steps, then run it as a service with the labels `vapt-deploy`.
4. Add these repository secrets (Settings > Secrets and variables > Actions):
   - `POSTGRES_PASSWORD`, `DATA_DIR` (for example `D:/Security Report Manager/Database`)
   - `SITE_HOST` (your domain, for example `www.securityreport.io`), `ACME_EMAIL`
   - `CF_API_TOKEN` (Cloudflare token with Zone.DNS Edit for the domain)
   - `TAILSCALE_IP` (the `100.x.y.z` address from step 2)
5. DNS: in Cloudflare, add an `A` record for the domain pointing to the `100.x.y.z` address (DNS only, not proxied). The name is public, but only tailnet devices can reach that address.

## Deploy
Push to the `backend` branch, or run the "Deploy to private host" workflow manually. Frontend changes are deployed with the same run, because the workflow checks out the `frontend` branch.

## Local
- `docker compose up -d` starts only Postgres for development.
- `docker compose --profile prod up -d --build` runs the whole stack by hand, using a `.env` file (see `env.example`).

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
