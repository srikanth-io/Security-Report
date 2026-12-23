#!/bin/sh
# Start the API container: build DATABASE_URL from the password the stack
# passes in, apply migrations, then run the server.
set -e
DATABASE_URL=$(printf 'postgresql://%s:%s@%s:5432/%s?schema=public' vapt "$DB_PASSWORD" db vapt)
export DATABASE_URL
unset DB_PASSWORD
# `api-start.sh reset-password` sets a new account password instead of starting the server.
if [ "${1:-}" = "reset-password" ]; then
  exec pnpm account:reset-password
fi
pnpm exec prisma migrate deploy --schema prisma/schema.prisma
exec pnpm exec tsx src/main.ts
