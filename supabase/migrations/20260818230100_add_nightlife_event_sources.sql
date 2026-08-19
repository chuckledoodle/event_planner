-- ============================================================
-- Add nightlife/comedy/music partner values to event_source enum
-- ============================================================
-- Twelve curated sources ingested by the shared sync-curated-events Edge
-- Function (Atlas sourcing v3, §A). All values added up front so follow-on
-- adapter PRs don't each need their own migration — matches the batching in
-- 20260817233253_add_curated_event_sources.sql.
--
-- Deferred (not added here): trivia leagues and Don't Tell Comedy.
--
-- Postgres does not allow using a newly-added enum value in the same
-- transaction that adds it, so each ALTER runs standalone.
-- ============================================================

alter type public.event_source add value if not exists 'tiny_cupboard';
alter type public.event_source add value if not exists 'brooklyn_comedy_collective';
alter type public.event_source add value if not exists 'ucb';
alter type public.event_source add value if not exists 'xanadu';
alter type public.event_source add value if not exists 'house_of_yes';
alter type public.event_source add value if not exists 'littlefield';
alter type public.event_source add value if not exists 'secret_science_club';
alter type public.event_source add value if not exists 'freddys';
alter type public.event_source add value if not exists 'other_half';
alter type public.event_source add value if not exists 'threes';
alter type public.event_source add value if not exists 'bohemian_hall';
alter type public.event_source add value if not exists 'barbes';
