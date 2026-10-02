#!/bin/bash
# Apply one migration file to PROD and record it in schema_migrations.
#   bash scripts/prod/apply-migration.sh supabase/migrations/<version>_<name>.sql
# Idempotent only if the SQL itself is (if not exists / or replace).
source "$(dirname "$0")/_lib.sh"
MIG=${1:?migration file}
BASE=$(basename "$MIG" .sql); VERSION=${BASE%%_*}; NAME=${BASE#*_}
echo "== $VERSION $NAME"
if [ -n "$(jpy "$(q "select version from supabase_migrations.schema_migrations where version='$VERSION'")" 'print(r[0]["version"] if r else "")')" ]; then
  echo "already recorded on prod; nothing done"; exit 0
fi
# Leading SQL comments would be read as flags by some tools; the API is fine,
# but strip them anyway so the statement list is clean.
SQL=$(grep -v '^--' "$ROOT/$MIG")
echo "== apply"; q "$SQL" | cut -c1-300; echo
echo "== record"; q "insert into supabase_migrations.schema_migrations (version, name, statements) values ('$VERSION', '$NAME', array[\$m\$$SQL\$m\$])" | cut -c1-200; echo
echo "== last 3 recorded:"; jpy "$(q "select version, name from supabase_migrations.schema_migrations order by version desc limit 3")" '[print("  ", x["version"], x["name"]) for x in r]'
