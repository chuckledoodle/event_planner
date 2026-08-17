-- ============================================================
-- Add 'atlas' to event_source enum
-- ============================================================
-- Third source of events, alongside 'nyc_gov' and 'ticketmaster'. Rows
-- are produced by the sync-atlas-seeded-events Edge Function from a
-- curated seed file of recurring NYC series (markets, museum nights,
-- summer outdoor programming).
--
-- Isolated in its own migration because Postgres does not allow using
-- a newly-added enum value in the same transaction that adds it.
-- ============================================================

alter type public.event_source add value 'atlas';
