-- ============================================================
-- New York Cares: sweep allow-list + daily pg_cron job
-- ============================================================
-- 1. sweep_unseen_events gains 'new_york_cares'. The sync skips full
--    sessions (capacity 0) and the site drops pulled ones, so in both
--    cases our copy goes unseen and the sweep hides it.
-- 2. Schedules sync-new-york-cares daily at 08:15 UTC (staggered after
--    the 08:00 nyc_gov + ticketmaster jobs), then DEACTIVATES it so it
--    matches the cost pause in 20260901233732_deactivate_all_cron_jobs.sql.
--    Re-enable with:
--      select cron.alter_job(
--        (select jobid from cron.job where jobname = 'sync-new-york-cares-daily'),
--        active := true);
--
-- PRE-REQ: 'supabase_url' and 'anon_key' vault secrets are already set
-- (established by 20260803120000_pg_cron_schedule_sync_edge_functions.sql).
--
-- IDEMPOTENCY: function is create-or-replace; the job is unscheduled by
-- name before rescheduling.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Sweep allow-list
-- ------------------------------------------------------------
create or replace function public.sweep_unseen_events(
  src text,
  window_start timestamptz,
  window_end timestamptz,
  run_started_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if src not in ('nyc_gov', 'ticketmaster', 'new_york_cares') then
    raise exception 'sweep_unseen_events: source % is not sweepable', src;
  end if;
  update public.events
     set hidden_at = now()
   where source = src::public.event_source
     and hidden_at is null
     and date >= window_start
     and date <  window_end
     and (last_seen_at is null or last_seen_at < run_started_at);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ------------------------------------------------------------
-- 2. Daily cron (scheduled inactive)
-- ------------------------------------------------------------
do $$
begin
  perform cron.unschedule('sync-new-york-cares-daily');
exception when others then null;
end $$;

select cron.schedule(
  'sync-new-york-cares-daily',
  '15 8 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/sync-new-york-cares',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    )
  );
  $$
);

-- Match the global cost pause: every sync job is inactive until the app
-- has users. Flip this one on with the alter_job statement in the header.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'sync-new-york-cares-daily'),
  active := false
);
