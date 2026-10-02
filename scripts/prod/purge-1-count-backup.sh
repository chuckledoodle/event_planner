#!/bin/bash
# PURGE step 1 of 2 (read-only): count + back up the rows the purge cron would
# delete on PROD (failed_permanent older than 30 days). Then run purge-2-delete.sh.
source "$(dirname "$0")/_lib.sh"
WHERE="status = 'failed_permanent' and updated_at < now() - interval '30 days'"
OUT="$BACKUPS/queue_purge_$(date +%Y%m%d_%H%M).json"

echo "== failed_permanent: PURGE (older than 30 days) vs keep"
jpy "$(q "select (updated_at < now() - interval '30 days') as to_purge, count(*) from public.event_ingest_queue where status = 'failed_permanent' group by 1 order by 1 desc")" \
  '[print("  ", "PURGE" if x["to_purge"] else "keep ", x["count"]) for x in r]'
echo "== to-purge by source"
jpy "$(q "select source, count(*) from public.event_ingest_queue where $WHERE group by 1 order by 2 desc")" \
  '[print("  ", x["source"].ljust(28), x["count"]) for x in r]'
q "select * from public.event_ingest_queue where $WHERE order by id" > "$OUT"
echo "== backup: $(jpy "$(cat "$OUT")" 'print(len(r))') rows -> $OUT"
echo "If that looks right: bash scripts/prod/purge-2-delete.sh"
