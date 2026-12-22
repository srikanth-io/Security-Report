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
