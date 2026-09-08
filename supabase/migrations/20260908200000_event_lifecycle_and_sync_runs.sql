-- ============================================================
-- Event lifecycle (seen / hidden / cancelled), sync run log, housekeeping
-- ============================================================
-- Feed syncs used to be add-or-refresh only: a row that fell out of the
-- NYC.gov or Ticketmaster feed (cancelled, rescheduled under a new id,
-- filtered out later) stayed live forever. This adds:
--
--   last_seen_at   stamped by every sync upsert
--   hidden_at      set by the post-sync sweep for rows the feed no longer
--                  returns; Discover / map exclude these. Never a delete,
--                  so a bad sweep is one UPDATE away from undone and RSVP
--                  history survives.
--   cancelled_at   set when the feed says cancelled; Discover hides, My
--                  Plans shows a badge.
--   sync_runs      one row per sync run with counts, for ops visibility.
--   sweep_unseen_events()  the sweep, source-restricted server-side.
--   archive-stale-events-monthly  cron: hard-delete hidden-for-30d and
--                  long-past feed rows nobody interacted with.
--
-- Curated / seeded / user-created rows are NEVER swept or archived by
-- source (see the function's allow-list and the cron's predicate).
-- ============================================================

-- ------------------------------------------------------------
-- 1. Columns
-- ------------------------------------------------------------
alter table public.events
  add column if not exists last_seen_at timestamptz,
  add column if not exists hidden_at timestamptz,
  add column if not exists cancelled_at timestamptz;

-- Discover filters `hidden_at is null and cancelled_at is null`; a partial
-- index on the rare non-null side keeps the common path cheap.
create index if not exists idx_events_hidden on public.events (hidden_at) where hidden_at is not null;
create index if not exists idx_events_cancelled on public.events (cancelled_at) where cancelled_at is not null;
create index if not exists idx_events_source_seen on public.events (source, last_seen_at);

-- Everything synced before this migration is "seen now" so the first
-- sweep after deploy doesn't hide the whole back-catalogue.
update public.events set last_seen_at = now()
 where last_seen_at is null and source in ('nyc_gov', 'ticketmaster');

-- ------------------------------------------------------------
-- 2. sync_runs
-- ------------------------------------------------------------
create table if not exists public.sync_runs (
  id bigint generated always as identity primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  fetched integer not null default 0,
  upserted integer not null default 0,
  cancelled integer not null default 0,
  hidden integer not null default 0,
  geocode_failed integer not null default 0,
  filtered integer not null default 0,
  swept boolean not null default false,
  sweep_skipped_reason text,
  error text
);

create index if not exists idx_sync_runs_source_time on public.sync_runs (source, started_at desc);

-- Ops-only. No client access at all; Edge Functions write via service role.
alter table public.sync_runs enable row level security;
revoke all on table public.sync_runs from anon, authenticated;

-- ------------------------------------------------------------
-- 3. The sweep
-- ------------------------------------------------------------
-- Hides rows of `src` dated in [window_start, window_end) that this run did
-- not touch (last_seen_at < run_started_at). Returns the number hidden.
-- Source allow-list is enforced HERE, not in the caller, so no future
-- function can sweep curated or user data by passing a different source.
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
  if src not in ('nyc_gov', 'ticketmaster') then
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

revoke all on function public.sweep_unseen_events(text, timestamptz, timestamptz, timestamptz) from public;
grant execute on function public.sweep_unseen_events(text, timestamptz, timestamptz, timestamptz) to service_role;

-- ------------------------------------------------------------
-- 4. Monthly housekeeping (plain SQL cron -- no Edge Function, no Mapbox)
-- ------------------------------------------------------------
-- Hard-deletes only what nobody can miss:
--   a) rows hidden for > 30 days, and
--   b) feed-sourced rows whose date is > 180 days past,
-- in both cases only when no RSVP (event_interests) and no share
-- (event_shares) references them. user_created rows are never touched.
-- Scheduled ACTIVE on purpose (Chuck, 2026-09-08) even while the sync
-- jobs stay paused: it costs nothing and only shrinks the table.
do $$
begin
  perform cron.unschedule('archive-stale-events-monthly');
exception when others then null;
end $$;

select cron.schedule(
  'archive-stale-events-monthly',
  '0 4 1 * *',
  $$
  delete from public.events e
   where e.source <> 'user_created'
     and (
       (e.hidden_at is not null and e.hidden_at < now() - interval '30 days')
       or
       (e.date < now() - interval '180 days')
     )
     and not exists (select 1 from public.event_interests i where i.event_id = e.id)
     and not exists (select 1 from public.event_shares s where s.event_id = e.id);
  $$
);
