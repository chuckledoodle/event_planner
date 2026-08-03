-- Allow user-created events to be added with just a street address instead of a
-- venue name. Existing rows are unaffected — the previous NOT NULL constraint
-- guarantees no nulls exist today.
alter table public.events alter column venue_name drop not null;

-- Persist the street address users enter. Previously only used to geocode
-- into lat/lng and neighborhood, then discarded. Storing it lets us show the
-- address as a display fallback when venue_name is null, and re-geocode later.
alter table public.events add column street_address text;
