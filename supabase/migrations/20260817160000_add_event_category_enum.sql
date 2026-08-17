-- ============================================================
-- Create event_category enum
-- ============================================================
-- Values mirror lib/event-categories.ts (EventCategory union).
-- Isolated migration because Postgres does not allow using a newly
-- created enum type in the same transaction that creates it.
--
-- Adding a new category later needs its own migration:
--   alter type public.event_category add value 'newvalue';
-- and a keyword rule in lib/event-categories.ts (plus its mobile +
-- edge mirrors).
-- ============================================================

create type public.event_category as enum (
  'music',
  'nightlife',
  'comedy',
  'theater',
  'film',
  'art',
  'food',
  'sports',
  'wellness',
  'talk',
  'community',
  'outdoors',
  'market',
  'kids',
  'fashion'
);
