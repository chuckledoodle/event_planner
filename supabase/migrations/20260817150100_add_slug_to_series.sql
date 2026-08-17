-- ============================================================
-- Add nullable slug column to series for source-imported grouping
-- ============================================================
-- User-created series keep slug NULL. System-imported series (Atlas
-- being the first) upsert on slug so re-runs of the seed ingest are
-- idempotent — same slug → same row, no duplicates.
--
-- The partial unique index enforces uniqueness only on the imported
-- namespace, leaving user-created series unconstrained.
-- ============================================================

alter table public.series add column slug text;

create unique index series_slug_uniq
  on public.series (slug)
  where slug is not null;
