-- ============================================================
-- Curated sync cron: one call, the function fans out
-- ============================================================
-- 20260819130000 made the cron loop over a hard-coded source list so each
-- source got its own invocation. That list then drifted: nyc_parks,
-- elsewhere, public_records and house_of_yes were added to sources.ts and
-- never to the cron, so they only ever ran by hand.
--
-- sync-curated-events now fans out itself when called without ?source (one
-- parallel child per source in sources.ts). The cron becomes a single call
-- and the source list lives in code only. Schedule and active flag are left
-- exactly as they are (paused since 20260901233732).
-- ============================================================

select cron.alter_job(
  (select jobid from cron.job where jobname = 'sync-curated-events-daily'),
  command := $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/sync-curated-events',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    timeout_milliseconds := 300000
  );
  $job$
);
