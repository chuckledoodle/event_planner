-- ============================================================
-- Add curated-partner values to event_source enum
-- ============================================================
-- Seven library/museum/garden partners ingested by the shared
-- sync-curated-events Edge Function. All values added up front so
-- follow-on adapter PRs don't each need their own migration.
--
-- Postgres does not allow using a newly-added enum value in the
-- same transaction that adds it, so each ALTER runs standalone.
-- ============================================================

alter type public.event_source add value 'nypl';
alter type public.event_source add value 'bpl';
alter type public.event_source add value 'qpl';
alter type public.event_source add value 'nyhs';
alter type public.event_source add value 'bbg';
alter type public.event_source add value 'green_wood';
alter type public.event_source add value 'symphony_space';
