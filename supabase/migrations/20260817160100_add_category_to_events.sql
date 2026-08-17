-- ============================================================
-- Add category column to events
-- ============================================================
-- Nullable — existing rows are backfilled by scripts/backfill-event-
-- categories.ts using classifyEvent(title, venue_name, source). All
-- ingest paths (sync-* edge fns, parse-event-*, user-create action)
-- write category at insert time going forward.
--
-- Why persist a derived value: category is used to server-side-filter
-- Discover queries. Deriving it at render made "category = art" require
-- a client-side filter over a LIMIT-capped fetch, so users saw only
-- the art events among the next N by-date events regardless of the
-- true corpus size. Persistence lets us push the filter to Postgres.
--
-- Reclassify workflow: when keyword rules in lib/event-categories.ts
-- change, re-run scripts/backfill-event-categories.ts.
-- ============================================================

alter table public.events add column category public.event_category;

-- Index the column so category-filtered Discover queries can push a
-- proper index scan rather than a seq scan + filter.
create index events_category_idx on public.events (category);
