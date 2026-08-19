-- ============================================================
-- Add 'volunteer' to event_category enum
-- ============================================================
-- New top-level category for volunteer / service events (park cleanups,
-- food banks, mutual aid, stewardship). Populated by the NYC Parks volunteer
-- source and picked up by the keyword classifier for other sources.
--
-- Standalone ALTER (Postgres forbids using a new enum value in the same
-- transaction that adds it). Keep in sync with the EventCategory unions +
-- keyword rules in lib/, mobile/, and _shared/ event-categories.ts.
-- ============================================================

alter type public.event_category add value if not exists 'volunteer';
