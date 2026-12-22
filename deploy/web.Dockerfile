# Build context is app/ (see api.Dockerfile).
# 1) Build the frontend from the frontend branch.
FROM node:22-bookworm-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /src
COPY frontend/ ./
RUN pnpm install --frozen-lockfile --ignore-scripts && pnpm --filter @vapt/web build

# 2) Caddy with the Cloudflare DNS plugin, so HTTPS works for a private IP
#    (Let's Encrypt uses a DNS challenge, not a public HTTP request).
FROM caddy:2-builder AS caddy
RUN xcaddy build --with github.com/caddy-dns/cloudflare

FROM caddy:2-alpine
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=build /src/frontend/dist /srv
COPY backend/deploy/Caddyfile /etc/caddy/Caddyfile
