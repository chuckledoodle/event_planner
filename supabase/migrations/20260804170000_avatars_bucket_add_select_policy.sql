-- ============================================================
-- Fix: avatars bucket needs a SELECT policy on storage.objects
-- ============================================================
-- Supabase's Storage service uploads via INSERT ... RETURNING *.
-- Even though the bucket is public and objects can be fetched via the CDN
-- without RLS, the RETURNING clause on the upload SQL requires a SELECT
-- policy on the row being returned. Without one, uploads fail with a
-- (misleading) "new row violates row-level security policy" error.
--
-- Adds:
--   - SELECT policy on storage.objects for authenticated users to see rows
--     in the avatars bucket. Public reads via CDN don't need this policy;
--     it exists purely to satisfy INSERT ... RETURNING.
--   - SELECT policy on storage.buckets so the bucket's existence is visible
--     to authenticated users (needed by some Storage service metadata calls).
-- ============================================================

create policy "Anyone can read avatars metadata"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "Anyone can read bucket metadata"
  on storage.buckets for select
  using (true);
