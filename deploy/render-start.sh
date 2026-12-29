#!/bin/sh
# Start the API on Render (or any host that passes DATABASE_URL directly).
# Unlike api-start.sh (the Docker-compose stack, which builds DATABASE_URL from
# DB_PASSWORD and a local `db` host), here DATABASE_URL is already set in the
# environment - point it at Supabase's Session pooler (port 5432).
set -e

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is not set (expected the Supabase connection string)." >&2
  exit 1
fi

# `render-start.sh reset-password` sets a new account password instead of starting.
if [ "${1:-}" = "reset-password" ]; then
  exec pnpm account:reset-password
fi
# `render-start.sh create-token` makes an API token for an AI agent (MCP).
if [ "${1:-}" = "create-token" ]; then
  exec pnpm account:create-token
fi

pnpm exec prisma migrate deploy --schema prisma/schema.prisma
exec pnpm exec tsx src/main.ts
