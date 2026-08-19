-- ============================================================
-- Add 'screen_slate' to event_source enum
-- ============================================================
-- Screen Slate (screenslate.com) is a curated daily listing of NYC repertory /
-- independent film screenings across ~50 cinemas. It runs Drupal with an open
-- JSON:API (same shape as NYPL), so one source populates the film category
-- across many venues. Filtered to the "New York" city taxonomy (Screen Slate
-- also covers SF/Bay Area).
--
-- Standalone ALTER (Postgres forbids using a new enum value in the same
-- transaction that adds it).
-- ============================================================

alter type public.event_source add value if not exists 'screen_slate';
