# Build context is app/ (see api.Dockerfile).
# 1) Build the frontend from the frontend branch.
FROM node:22-bookworm-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /src
COPY frontend/ ./
RUN pnpm install --frozen-lockfile --ignore-scripts && pnpm --filter @security-report/web build

# 2) Caddy serves it over plain HTTP inside the Docker network; HTTPS is done
#    by Cloudflare in front of the tunnel (see Caddyfile).
FROM caddy:2-alpine
COPY --from=build /src/frontend/dist /srv
COPY backend/deploy/Caddyfile /etc/caddy/Caddyfile
