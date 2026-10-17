#!/bin/bash
# One manual pass of the paused sync crons on PROD, then drain the LLM queue.
#   1. fire ticketmaster, nyc-events, new-york-cares, seeded, and the curated
#      fan-out (16 sources; NYPL chunks chain themselves)
#   2. wait for the four sync responses
#   3. wait for the fan-out children to finish
#   4. drain: process-curated-events until the queue is empty (SKIP_DRAIN=1 to skip)
# Not run here: purge-failed-queue-rows (a DELETE; see purge-*.sh) and
# archive-stale-events (still active, monthly).
source "$(dirname "$0")/_lib.sh"

echo "== 1. firing syncs"
declare -a SYNCS=(sync-ticketmaster sync-nyc-events sync-new-york-cares sync-atlas-seeded-events)
declare -a IDS=()   # parallel to SYNCS (macOS bash 3.2 has no declare -A)
for fn in "${SYNCS[@]}"; do id=$(fire_fn "$fn" 300000); IDS+=("$id"); echo "  $fn id=$id"; done
FAN_ID=$(fire_fn sync-curated-events 300000); echo "  sync-curated-events (fan-out) id=$FAN_ID"

echo "== 2. sync responses"
for i in "${!SYNCS[@]}"; do
  fn=${SYNCS[$i]}; res=$(wait_for "${IDS[$i]}" 300); echo "  $fn: ${res%%|*} ${res#*|}" | cut -c1-230
done
res=$(wait_for "$FAN_ID" 120); echo "  fan-out: ${res%%|*} ${res#*|}" | cut -c1-120

echo "== 3. curated children (16 sources + NYPL chunks)"
prev=-1; same=0; waited=0
while [ "$waited" -lt 480 ]; do
  sleep 15; waited=$((waited + 15))
  n=$(jpy "$(q "select count(*) as n from net._http_response where id > $FAN_ID")" 'print(r[0]["n"])')
  if [ "$n" = "$prev" ]; then same=$((same + 1)); else same=0; fi
  prev=$n
  if [ "$n" -ge 16 ] && [ "$same" -ge 2 ]; then break; fi
done
jpy "$(q "select status_code, left(coalesce(content, error_msg, ''), 150) as body from net._http_response where id > $FAN_ID order by id")" \
  'import re
for x in r:
    m=re.search(r"\"(\w+)\":\{\"candidates_fetched\":(\d+),\"candidates_enqueued\":(\d+)", x["body"])
    print("  ", x["status_code"], (f"{m.group(1)}: fetched {m.group(2)}, enqueued {m.group(3)}" if m else x["body"]))'

if [ "${SKIP_DRAIN:-0}" = "1" ]; then echo "== 4. drain skipped"; else
  echo "== 4. drain (queue: $(queue_state))"
  total=0
  for i in $(seq 1 "${MAX_PASSES:-60}"); do
    id=$(fire_fn process-curated-events 150000)
    res=$(wait_for "$id" 170); status=${res%%|*}; body=${res#*|}
    read -r claimed upserted rate_limited depth <<<"$(J="$body" python3 -c '
import json,os
try:
    d=json.loads(os.environ["J"]); print(d.get("claimed",0), d.get("upserted",0), d.get("rate_limited",0), d.get("queue_depth_after",-1))
except Exception: print("0 0 0 -1")')"
    echo "  pass $i: http $status claimed=$claimed upserted=$upserted rate_limited=$rate_limited depth_after=$depth"
    total=$((total + upserted))
    if [ "$status" != "200" ]; then echo "  stopping: non-200"; break; fi
    if [ "$rate_limited" != "0" ]; then echo "  stopping: rate limited, rerun later"; break; fi
    if [ "$claimed" = "0" ] || [ "$depth" = "0" ]; then echo "  queue drained"; break; fi
    sleep 3
  done
  echo "  upserted this run: $total"
fi

echo "== done: queue $(queue_state); upcoming events $(upcoming_count)"
