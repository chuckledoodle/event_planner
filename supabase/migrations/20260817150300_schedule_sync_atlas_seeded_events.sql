-- ============================================================
-- Schedule sync-atlas-seeded-events via pg_cron (monthly)
-- ============================================================
-- Curated Atlas series don't need daily refresh — the seed is static
-- and changes only when we edit the JSON. Monthly cadence is enough
-- to keep the rolling 90-day event window populated as time advances.
--
-- PRE-REQ: 'supabase_url' and 'anon_key' vault secrets are already set
-- (established by 20260803140000_pg_cron_schedule_sync_edge_functions.sql).
--
-- IDEMPOTENCY: unschedule any prior job by the same name before
-- rescheduling, so re-running is safe.
-- ============================================================

-- Unschedule any prior job by name (safe if none exist).
do $$
begin
  perform cron.unschedule('sync-atlas-seeded-events-monthly');
exception when others then null;
end $$;

-- Schedule sync-atlas-seeded-events at 05:00 UTC on the 1st of each month.
select cron.schedule(
  'sync-atlas-seeded-events-monthly',
  '0 5 1 * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/sync-atlas-seeded-events',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    )
  );
  $$
);
