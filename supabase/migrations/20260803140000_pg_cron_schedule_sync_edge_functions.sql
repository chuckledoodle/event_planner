-- ============================================================
-- Schedule Edge Function syncs via pg_cron
-- ============================================================
-- Moves the daily 8am UTC sync jobs from Vercel crons to pg_cron + pg_net,
-- calling the Edge Functions sync-ticketmaster and sync-nyc-events.
--
-- PRE-REQ before applying (one-time per environment):
-- Set two Vault secrets so this migration stays env-portable.
-- In Supabase Dashboard → SQL Editor, run:
--
--   select vault.create_secret('https://<project-ref>.supabase.co', 'supabase_url');
--   select vault.create_secret('<anon-key>', 'anon_key');
--
-- Values are in Dashboard → Project Settings → API.
--
-- IDEMPOTENCY: this migration unschedules any prior jobs by the same name
-- before rescheduling, so re-running is safe.
-- ============================================================

-- Enable extensions
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Unschedule any prior jobs by name (safe if none exist).
-- cron.unschedule errors if the job doesn't exist, so wrap in DO + exception handler.
do $$
begin
  perform cron.unschedule('sync-ticketmaster-daily');
exception when others then null;
end $$;

do $$
begin
  perform cron.unschedule('sync-nyc-events-daily');
exception when others then null;
end $$;

-- Schedule sync-ticketmaster at 8am UTC daily
select cron.schedule(
  'sync-ticketmaster-daily',
  '0 8 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/sync-ticketmaster',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    )
  );
  $$
);

-- Schedule sync-nyc-events at 8am UTC daily
select cron.schedule(
  'sync-nyc-events-daily',
  '0 8 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/sync-nyc-events',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    )
  );
  $$
);
