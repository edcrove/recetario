#!/usr/bin/env bash
# Restore a dump made by db-backup.sh into an EMPTY database.
#   DATABASE_URL=postgres://…/new_db scripts/db-restore.sh recetario-….dump
# Refuses to run against a database that already has tables, so it can never
# overwrite live data by mistake.
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL to the empty database to restore into}"
dump="${1:?pass the dump file}"
[ -s "$dump" ] || { echo "no such dump: $dump" >&2; exit 1; }

# Local pg tools when installed, else the postgres:17 image in Docker
# (localhost in the URL is reached as host.docker.internal there).
if command -v pg_restore >/dev/null 2>&1; then
  db="$DATABASE_URL"
  run() { "$@"; }
else
  db="${DATABASE_URL//@localhost:/@host.docker.internal:}"
  db="${db//@127.0.0.1:/@host.docker.internal:}"
  run() { docker run --rm -i postgres:17-alpine "$@"; }
fi

tables=$(run psql "$db" -Atc \
  "select count(*) from information_schema.tables where table_schema='public'" </dev/null)
if [ "$tables" != "0" ]; then
  echo "refusing: the target database already has $tables tables" >&2
  exit 1
fi
run pg_restore --no-owner --no-privileges --exit-on-error --dbname="$db" <"$dump"
echo "restored $dump"
