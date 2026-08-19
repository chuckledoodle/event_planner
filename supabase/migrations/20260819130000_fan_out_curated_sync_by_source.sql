-- ============================================================
-- Fan out the daily curated sync into one invocation per source
-- ============================================================
-- Previously a single cron job hit sync-curated-events with no ?source, so the
-- function fetched all ~12 sources SERIALLY inside one Edge Function invocation.
-- A single slow source (BPL, whose polite crawl-delay made it hang ~150s) would
-- exhaust the wall-clock and every source after it in the serial order never
-- ran. That's why the newer sources sat at zero.
--
-- Fix: keep one cron job, but have it fire one net.http_post PER source. pg_net
-- is asynchronous (it enqueues the request and returns), so each becomes an
-- INDEPENDENT function invocation with its own 150s budget — one slow source
-- can no longer block the others.
--
-- NOTE: keep this source list in sync with SOURCES in
-- supabase/functions/sync-curated-events/sources.ts. The process-curated-events
-- cron (queue drain) is unchanged.
-- ============================================================

do $$
begin
  perform cron.unschedule('sync-curated-events-daily');
exception when others then null;
end $$;

select cron.schedule(
  'sync-curated-events-daily',
  '0 7 * * *',
  $job$
  do $inner$
  declare
    s text;
    base_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url');
    anon text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
  begin
    foreach s in array array[
      'nypl', 'green_wood', 'nyhs', 'bpl', 'qpl', 'bbg', 'symphony_space',
      'brooklyn_comedy_collective', 'freddys', 'tiny_cupboard', 'viewcy', 'screen_slate'
    ] loop
      perform net.http_post(
        url := base_url || '/functions/v1/sync-curated-events?source=' || s,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || anon
        )
      );
    end loop;
  end
  $inner$;
  $job$
);
