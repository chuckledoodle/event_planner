-- ============================================================
-- Deactivate every pg_cron job (cost pause)
-- ============================================================
-- The app has no active users right now and the scheduled syncs were
-- still geocoding against Mapbox nightly ($60 bill). Pause all of them
-- until the app ships.
--
-- DEACTIVATE, don't unschedule: `active = false` keeps each job's name,
-- schedule and command intact, so re-enabling is a one-line flip rather
-- than a re-run of the original scheduling migrations.
--
-- Blanket over cron.job (not a hardcoded name list) so jobs created
-- outside migrations are caught too.
--
-- TO RE-ENABLE (all jobs):
--   do $$ declare j record; begin
--     for j in select jobid from cron.job loop
--       perform cron.alter_job(j.jobid, active := true);
--     end loop;
--   end $$;
-- Or a single job: select cron.alter_job(
--   (select jobid from cron.job where jobname = '<name>'), active := true);
--
-- IDEMPOTENCY: re-running is a no-op on already-inactive jobs.
-- ============================================================

do $$
declare
  j record;
begin
  for j in select jobid, jobname from cron.job where active loop
    perform cron.alter_job(j.jobid, active := false);
    raise notice 'deactivated cron job: % (jobid %)', j.jobname, j.jobid;
  end loop;
end $$;
