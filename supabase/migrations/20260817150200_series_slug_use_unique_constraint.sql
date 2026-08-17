-- ============================================================
-- Replace partial unique index on series.slug with a full unique constraint
-- ============================================================
-- The prior migration created a partial unique index
-- (WHERE slug IS NOT NULL). Postgres itself accepts that as an
-- ON CONFLICT target when the WHERE predicate is repeated in the
-- statement, but PostgREST's `upsert(..., { onConflict: 'slug' })`
-- doesn't emit the predicate, so it fails with "no unique or exclusion
-- constraint matching the ON CONFLICT specification."
--
-- A plain UNIQUE constraint works: Postgres treats NULL as distinct
-- from all other values (including other NULLs) in unique constraints
-- by default, so multiple user-created series with slug=NULL are still
-- allowed — the same property the partial index was meant to preserve.
-- ============================================================

drop index if exists public.series_slug_uniq;

alter table public.series
  add constraint series_slug_uniq unique (slug);
