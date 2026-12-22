# Backups

Family recipes live in one Postgres. Two layers protect them:

1. **Railway snapshots** (automatic, on the Postgres service's Backups tab): turn on the
   daily schedule when you create the database. They restore the whole volume in place.
2. **Your own dump** (this guide): a file you keep outside Railway, so an account or
   project problem cannot take the recipes with it. Do it once a week, and before every
   migration you deploy by hand.

## Make a backup

```bash
DATABASE_URL='<the Postgres public URL from Railway>' scripts/db-backup.sh
```

It writes `recetario-<date>.dump` in the current folder (pg_dump custom format). It uses your
local `pg_dump` if installed, else Docker. Keep the file somewhere private (it holds accounts
and password hashes): never in this repo.

## Restore (tested)

`scripts/db-restore.sh` only restores into an **empty** database and refuses otherwise, so it
cannot overwrite live data.

1. Create an empty Postgres (a new Railway Postgres service, or locally:
   `docker run -d --name restore -e POSTGRES_PASSWORD=pw -p 5435:5432 postgres:17-alpine`).
2. Restore:
   ```bash
   DATABASE_URL='postgres://postgres:pw@localhost:5435/postgres' scripts/db-restore.sh recetario-<date>.dump
   ```
3. Point the API's `DATABASE_URL` at it and redeploy. `start:prod` runs migrations, which are
   already applied in the dump, so it starts straight away.

Verified on 2026-12-20 against the E2E database: users, recipes, ingredients, the ingredient
catalog and the 23 migrations came back with identical counts, and a second restore into the
same database was refused.
