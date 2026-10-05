#!/bin/bash
# PURGE step 2 of 2 (DELETE): same predicate as the purge cron. Refuses without
# a backup from today whose row count matches the live count.
source "$(dirname "$0")/_lib.sh"
WHERE="status = 'failed_permanent' and updated_at < now() - interval '30 days'"

BK=$(ls -t "$BACKUPS"/queue_purge_"$(date +%Y%m%d)"_*.json 2>/dev/null | head -1 || true)
[ -n "$BK" ] || { echo "No backup from today. Run purge-1-count-backup.sh first."; exit 1; }
BK_ROWS=$(jpy "$(cat "$BK")" 'print(len(r))')
NOW=$(jpy "$(q "select count(*) as n from public.event_ingest_queue where $WHERE")" 'print(r[0]["n"])')
echo "backup $BK: $BK_ROWS rows; matching now: $NOW"
[ "$NOW" = "$BK_ROWS" ] || { echo "Counts differ. Re-run step 1, then this."; exit 1; }

echo "== deleting"
jpy "$(q "with d as (delete from public.event_ingest_queue where $WHERE returning source) select source, count(*) from d group by 1 order by 2 desc")" \
  '[print("  ", x["source"].ljust(28), x["count"]) for x in r]; print("  deleted total:", sum(x["count"] for x in r))'
echo "== remaining failed_permanent: $(jpy "$(q "select count(*) as n from public.event_ingest_queue where status = '"'"'failed_permanent'"'"'")" 'print(r[0]["n"])')"
