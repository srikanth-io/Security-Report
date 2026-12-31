#!/bin/sh
# Start the API container: build the database addresses from the password the
# stack passes in, apply migrations, then run the server.
# The server goes through Supabase's connection pooler, so it and a development
# API on the same PC cannot use up the database's 100 connections. Migrations
# and pg_dump need a connection of their own and go to the database directly.
set -e
DATABASE_DIRECT_URL=$(printf 'postgresql://%s:%s@%s:5432/postgres?schema=public' security_report "$DB_PASSWORD" db)
DATABASE_URL=$(printf 'postgresql://%s.%s:%s@%s:6543/postgres?schema=public&pgbouncer=true' security_report "$POOLER_TENANT_ID" "$DB_PASSWORD" supavisor)
export DATABASE_URL DATABASE_DIRECT_URL
unset DB_PASSWORD
# `api-start.sh reset-password` sets a new account password instead of starting the server.
if [ "${1:-}" = "reset-password" ]; then
  exec pnpm account:reset-password
fi
# `api-start.sh create-token` makes an API token for an AI agent (MCP).
if [ "${1:-}" = "create-token" ]; then
  exec pnpm account:create-token
fi
DATABASE_URL="$DATABASE_DIRECT_URL" pnpm exec prisma migrate deploy --schema prisma/schema.prisma
exec pnpm exec tsx src/main.ts
