#!/usr/bin/env bash
# Dump a Recetario database to a compressed file (pg_dump custom format).
#   DATABASE_URL=postgres://… scripts/db-backup.sh [out-file]
# Uses the local pg_dump when installed, else the postgres:17 image in Docker
# (localhost in the URL is reached as host.docker.internal).
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL to the database to back up}"
out="${1:-recetario-$(date +%Y%m%d-%H%M%S).dump}"

if command -v pg_dump >/dev/null 2>&1; then
  pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" >"$out"
else
  url="${DATABASE_URL//@localhost:/@host.docker.internal:}"
  url="${url//@127.0.0.1:/@host.docker.internal:}"
  docker run --rm postgres:17-alpine \
    pg_dump --format=custom --no-owner --no-privileges "$url" >"$out"
fi

[ -s "$out" ] || { echo "backup is empty: $out" >&2; exit 1; }
echo "backup written: $out ($(wc -c <"$out" | tr -d ' ') bytes)"
