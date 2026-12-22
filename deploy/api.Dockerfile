# Build context is the folder that holds both branch checkouts:
#   app/backend/  (backend branch)   app/frontend/ (frontend branch)
FROM node:22-bookworm-slim

ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable

WORKDIR /app/backend
COPY backend/ ./

# --ignore-scripts skips the root 'prepare' hook (it needs a .git folder); Prisma's
# engine download is run explicitly below.
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @vapt/api...
RUN pnpm rebuild prisma @prisma/engines
# Google Chrome is needed because the report renderer uses Playwright's "chrome" channel.
RUN pnpm --filter @vapt/api exec playwright install --with-deps chrome \
 && pnpm --filter @vapt/api exec prisma generate --schema prisma/schema.prisma

WORKDIR /app/backend/backend
# Set after install: production mode would skip the dev dependencies (prisma, tsx).
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 TRUST_PROXY=1
EXPOSE 3001
CMD ["sh", "/app/backend/deploy/api-start.sh"]
