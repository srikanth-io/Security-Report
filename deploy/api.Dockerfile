# Build context is the folder that holds both branch checkouts:
#   app/backend/  (backend branch)   app/frontend/ (frontend branch)
FROM node:22-bookworm-slim

ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable

# pg_dump for backups. It must not be older than the database server (16), and
# Debian's own package is, so it comes from the PostgreSQL project's repository.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc -o /usr/share/keyrings/pgdg.asc \
 && echo "deb [signed-by=/usr/share/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-16 \
 && rm -rf /var/lib/apt/lists/*
ENV PG_DUMP=/usr/lib/postgresql/16/bin/pg_dump

WORKDIR /app/backend
COPY backend/ ./

# --ignore-scripts skips the root 'prepare' hook (it needs a .git folder); Prisma's
# engine download is run explicitly below.
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @security-report/api...
RUN pnpm rebuild prisma @prisma/engines
# Google Chrome is needed because the report renderer uses Playwright's "chrome" channel.
RUN pnpm --filter @security-report/api exec playwright install --with-deps chrome \
 && pnpm --filter @security-report/api exec prisma generate --schema prisma/schema.prisma

WORKDIR /app/backend/backend
# Set after install: production mode would skip the dev dependencies (prisma, tsx).
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 TRUST_PROXY=1 SECURITY_REPORT_DATA_DIR=/app/backend/data
EXPOSE 3001
CMD ["sh", "/app/backend/deploy/api-start.sh"]
