# Backend image for Render (and any single-container host).
#
# Unlike api.Dockerfile (built by the deploy workflow from an assembled folder
# that holds both branch checkouts), this builds straight from the backend
# repo root as the context: that root already holds backend/ (the @vapt/api
# package), packages/ (shared, content, report) and deploy/. Render builds it
# with dockerfilePath deploy/render.Dockerfile and dockerContext "." (see
# render.yaml). The DB is external (Supabase), so no Postgres here.
FROM node:22-bookworm-slim

ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable

# pg_dump 16 for backups. It must not be older than the database server (16),
# and Debian's own package is, so it comes from the PostgreSQL project's repo.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc -o /usr/share/keyrings/pgdg.asc \
 && echo "deb [signed-by=/usr/share/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-16 \
 && rm -rf /var/lib/apt/lists/*
ENV PG_DUMP=/usr/lib/postgresql/16/bin/pg_dump

WORKDIR /app/backend
# Context is the repo root; copy the whole workspace (node_modules, .git, data
# and .env are excluded by render.Dockerfile.dockerignore).
COPY . ./

# --ignore-scripts skips the root 'prepare' hook (it needs a .git folder);
# Prisma's engine download is run explicitly below.
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @vapt/api...
RUN pnpm rebuild prisma @prisma/engines
# Google Chrome for the Playwright "chrome" channel used by the report renderer.
RUN pnpm --filter @vapt/api exec playwright install --with-deps chrome \
 && pnpm --filter @vapt/api exec prisma generate --schema prisma/schema.prisma

WORKDIR /app/backend/backend
# HOST=0.0.0.0 so Render can reach it; PORT is injected by Render and read by
# main.ts. TRUST_PROXY=1 so req.ip comes from the forwarded address.
ENV NODE_ENV=production HOST=0.0.0.0 TRUST_PROXY=1 VAPT_DATA_DIR=/app/backend/data
# Render's filesystem is ephemeral: VAPT_DATA_DIR holds only on-demand backup
# archives, which do not survive a restart — download them after creating one.
CMD ["sh", "/app/backend/deploy/render-start.sh"]
