-- ============================================================
-- Schedule sync-curated-events via pg_cron (daily)
-- ============================================================
-- Runs 1 hour ahead of the existing 8am UTC sync jobs to spread load.
-- Invokes the shared curated-partners function with no ?source filter,
-- so all registered adapters (currently just NYPL; more added in
-- follow-on PRs) run in serial.
--
-- PRE-REQ: 'supabase_url' and 'anon_key' vault secrets are already set
-- (established by 20260803140000_pg_cron_schedule_sync_edge_functions.sql).
--
-- IDEMPOTENCY: unschedule any prior job by the same name before
-- rescheduling, so re-running is safe.
-- ============================================================

do $$
begin
  perform cron.unschedule('sync-curated-events-daily');
exception when others then null;
end $$;

select cron.schedule(
  'sync-curated-events-daily',
  '0 7 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/sync-curated-events',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    )
  );
  $$
);
