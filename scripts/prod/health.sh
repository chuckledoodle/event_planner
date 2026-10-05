#!/bin/bash
# Read-only: PROD database size, hot-table row counts, connection headroom,
# and the slowest frequently-called statements (if pg_stat_statements is on).
source "$(dirname "$0")/_lib.sh"

echo "== database"
jpy "$(q "select pg_size_pretty(pg_database_size(current_database())) as db_size,
                 current_setting('max_connections') as max_conn,
                 (select count(*) from pg_stat_activity) as conns_now,
                 version() as pg")" \
  'x=r[0]; print("  size", x["db_size"], "| max_connections", x["max_conn"], "| open now", x["conns_now"]); print("  ", x["pg"][:40])'

echo "== rows + size (hot tables)"
jpy "$(q "select relname, n_live_tup as rows, pg_size_pretty(pg_total_relation_size(relid)) as total
          from pg_stat_user_tables where schemaname='public'
            and relname in ('users','friendships','event_interests','events','event_shares','event_ingest_queue','push_tokens','user_blocks','dating_profiles','user_phones')
          order by n_live_tup desc")" \
  '[print("  ", x["relname"].ljust(20), str(x["rows"]).rjust(8), x["total"].rjust(10)) for x in r]'

echo "== friend graph shape"
jpy "$(q "select (select count(*) from public.friendships where status='accepted') as accepted,
                 (select count(*) from public.users) as users,
                 (select coalesce(max(c),0) from (select count(*) c from public.friendships where status='accepted' group by requester_id) s) as max_out_degree")" \
  'x=r[0]; print("  users", x["users"], "| accepted friendships", x["accepted"], "| max friendships for one requester", x["max_out_degree"])'

echo "== top statements by total time (pg_stat_statements)"
jpy "$(q "select left(regexp_replace(query, '\s+', ' ', 'g'), 110) as q, calls, round(mean_exec_time::numeric, 1) as mean_ms, round(total_exec_time::numeric/1000, 1) as total_s
          from pg_stat_statements where query not ilike '%pg_stat%' order by total_exec_time desc limit 8" 2>/dev/null || echo '[]')" \
  '[print("  ", str(x["calls"]).rjust(7), "calls", str(x["mean_ms"]).rjust(8), "ms avg", str(x["total_s"]).rjust(8), "s |", x["q"]) for x in r] if isinstance(r, list) else print("  (pg_stat_statements not available)")'
