-- ============================================================
-- Reschedule sync-curated-events to run after the Gemini free-tier reset
-- ============================================================
-- Original 07:00 UTC placed the job about 1 hour BEFORE Google's Gemini
-- free-tier daily quota reset (midnight Pacific ≈ 08:00 UTC). That meant
-- each daily run would fire against a mostly-depleted quota. Moving to
-- 10:00 UTC gives ~2 hours of headroom after the reset, so the first
-- daily hit lands on a fresh quota.
--
-- Once we upgrade to paid AI Gateway credits this becomes cosmetic and
-- we can move it back to spread load with the other sync jobs.
--
-- IDEMPOTENCY: same job name as the prior migration; unschedule-then-schedule
-- pattern is safe to re-run.
-- ============================================================

do $$
begin
  perform cron.unschedule('sync-curated-events-daily');
exception when others then null;
end $$;

select cron.schedule(
  'sync-curated-events-daily',
  '0 10 * * *',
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
