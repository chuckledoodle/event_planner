-- ============================================================
-- Daily purge of stale failed_permanent rows in event_ingest_queue
-- ============================================================
-- The processor leaves rows in status='failed_permanent' when the LLM
-- confidently rejects an event (not relevant), when the coord chain
-- can't produce a neighborhood, or when a candidate exhausts its retry
-- budget. Those rows are kept for ops inspection but should be cleaned
-- up eventually so the table doesn't grow without bound.
--
-- 30 days is a generous review window — if we haven't looked at a
-- failed row in a month, we probably won't. Bump if we ever start
-- routinely auditing rejections.
--
-- Runs as a plain SQL cron (no Edge Function needed) at 03:00 UTC
-- daily — off-peak, well away from the fetch and processor windows.
--
-- IDEMPOTENCY: unschedule any prior job by the same name first.
-- ============================================================

do $$
begin
  perform cron.unschedule('purge-failed-queue-rows-daily');
exception when others then null;
end $$;

select cron.schedule(
  'purge-failed-queue-rows-daily',
  '0 3 * * *',
  $$
  delete from public.event_ingest_queue
   where status = 'failed_permanent'
     and updated_at < now() - interval '30 days';
  $$
);
