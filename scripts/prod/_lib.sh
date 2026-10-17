# Shared helpers for scripts/prod/*. Source it; don't run it.
#
# Prod (pctwlpxzqyyxwqearegz) is reached through the Supabase Management API
# SQL endpoint with SUPABASE_ACCESS_TOKEN from .env.local. Edge functions are
# fired the way the (paused) crons fire them: pg_net + vault secrets, so no
# anon key leaves the database. Never `supabase link` to prod (CLAUDE.md).
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
# SUPABASE_PROJECT_REF=ikakeopprtfcvoyyxxkn to point a read-only script at dev.
PROD_REF=${SUPABASE_PROJECT_REF:-pctwlpxzqyyxwqearegz}
SUPABASE_TOKEN=$(grep '^SUPABASE_ACCESS_TOKEN=' "$ROOT/.env.local" | cut -d= -f2- | tr -d "\"'")
BACKUPS="$ROOT/scripts/prod/backups"
mkdir -p "$BACKUPS"

# q <sql> -> JSON rows (array) from prod
q() {
  curl -sS -X POST "https://api.supabase.com/v1/projects/$PROD_REF/database/query" \
    -H "Authorization: Bearer $SUPABASE_TOKEN" -H "Content-Type: application/json" \
    --data-binary "$(python3 -c 'import json,sys;print(json.dumps({"query":sys.stdin.read()}))' <<<"$1")"
}

# jpy <json> <python>  : runs python with r = parsed JSON. Quote the python
# in single quotes; use double quotes inside it.
jpy() { J="$1" python3 -c "import json,os,sys; r=json.loads(os.environ['J'])
if isinstance(r, dict): sys.exit('prod API returned an error instead of rows: ' + json.dumps(r)[:500])
$2"; }

# fire_fn <edge-function> [timeout_ms] -> pg_net request id
fire_fn() {
  local sql
  sql="select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/$1',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')),
    timeout_milliseconds := ${2:-150000}) as id"
  jpy "$(q "$sql")" 'print(r[0]["id"])'
}

# wait_for <request id> [max_seconds] -> "status|body" ("timeout|" if none)
wait_for() {
  local id=$1 max=${2:-170} waited=0 out
  while [ "$waited" -lt "$max" ]; do
    out=$(jpy "$(q "select status_code, coalesce(content, error_msg, '') as body from net._http_response where id = $id")" \
      'print(str(r[0]["status_code"])+"|"+r[0]["body"] if r else "")')
    if [ -n "$out" ]; then echo "$out"; return 0; fi
    sleep 5; waited=$((waited + 5))
  done
  echo "timeout|"
}

queue_state() {
  jpy "$(q "select status, count(*) from public.event_ingest_queue group by 1 order by 1")" \
    'print(", ".join(x["status"]+"="+str(x["count"]) for x in r) or "empty")'
}

upcoming_count() { jpy "$(q "select count(*) as n from public.upcoming_events")" 'print(r[0]["n"])'; }
