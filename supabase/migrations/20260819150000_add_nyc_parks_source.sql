-- ============================================================
-- Add 'nyc_parks' to event_source enum
-- ============================================================
-- NYC Parks (nycgovparks.org) events — the volunteer listing (forced to the
-- 'volunteer' category) and the "must-see" listing (normal classification).
-- These are NYC-gov public events and may overlap the nyc_gov source, so the
-- processor dedups them against same-day nyc_gov events.
--
-- Standalone ALTER (Postgres forbids using a new enum value in the same
-- transaction that adds it).
-- ============================================================

alter type public.event_source add value if not exists 'nyc_parks';
