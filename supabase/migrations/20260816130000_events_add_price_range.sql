-- ============================================================
-- Add price range fields to events
-- ============================================================
-- Ticketmaster's Discovery API returns a `priceRanges` array for events
-- where a price is publicly available. Persisting it lets the app:
--   - Show a "Free" badge when min = max = 0
--   - Later, show "From $X" ranges for paid events
--   - Filter/sort by price in Explore
--
-- All three columns are nullable — many events don't publish a price
-- (season tickets, packages, private sales), and user-created events
-- won't have one either. Downstream code must treat null as "unknown".
-- ============================================================

alter table public.events
  add column if not exists price_min numeric,
  add column if not exists price_max numeric,
  add column if not exists price_currency text;
