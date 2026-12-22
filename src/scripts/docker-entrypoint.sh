#!/bin/sh
# Applies database migrations, then starts the Next.js server.
#
# Normal case: `prisma migrate deploy` applies any pending migration.
#
# P3005 (the database already has tables but no migration history, because it
# was created with `db push`): sync it with a non-destructive `db push` (no
# --accept-data-loss, so it refuses anything that would drop data), then mark
# every existing migration as applied. After this one-time baseline, later
# deploys go through `migrate deploy` like any other database.
set -u

if [ -n "${DATABASE_URL:-}" ]; then
  if output=$(prisma migrate deploy 2>&1); then
    echo "$output"
  else
    echo "$output"
    if echo "$output" | grep -q "P3005"; then
      echo "Base de dados sem histórico de migrações. A fazer o baseline."
      if prisma db push --skip-generate; then
        for dir in prisma/migrations/*/; do
          [ -d "$dir" ] || continue
          name=$(basename "$dir")
          prisma migrate resolve --applied "$name" ||
            echo "Aviso: não foi possível marcar $name como aplicada."
        done
      else
        echo "Aviso: db push recusou sincronizar o schema. Verifica a base de dados."
      fi
    else
      echo "Aviso: prisma migrate deploy falhou. A tentar db push sem perda de dados."
      prisma db push --skip-generate ||
        echo "Aviso: não foi possível sincronizar o schema do Prisma."
    fi
  fi
fi

exec node server.js
