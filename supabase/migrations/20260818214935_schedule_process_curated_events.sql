-- ============================================================
-- Schedule process-curated-events via pg_cron (every 5 min)
-- ============================================================
-- Path C processor: drains rows from event_ingest_queue, calls the LLM,
-- upserts to public.events. Rate-limited attempts get deferred, so this
-- cadence lets the queue drain steadily without needing a big single
-- invocation that would blow the 150s wall-clock cap.
--
-- PRE-REQ: 'supabase_url' and 'anon_key' vault secrets are set
-- (established by 20260803140000_pg_cron_schedule_sync_edge_functions.sql).
--
-- IDEMPOTENCY: unschedule prior job by name before rescheduling.
-- ============================================================

do $$
begin
  perform cron.unschedule('process-curated-events-every-5-min');
exception when others then null;
end $$;

select cron.schedule(
  'process-curated-events-every-5-min',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/process-curated-events',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    )
  );
  $$
);
