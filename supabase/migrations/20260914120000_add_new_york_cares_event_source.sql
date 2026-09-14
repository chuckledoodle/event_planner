-- ============================================================
-- Add 'new_york_cares' to event_source enum
-- ============================================================
-- Rows are produced by the sync-new-york-cares Edge Function from the
-- New York Cares session search feed (see docs/new-york-cares-api.md).
--
-- Isolated in its own migration because Postgres does not allow using
-- a newly-added enum value in the same transaction that adds it.
-- ============================================================

alter type public.event_source add value if not exists 'new_york_cares';
