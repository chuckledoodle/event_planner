-- ============================================================
-- users.email_sha256 — email-based contact matching
-- ============================================================
-- Phone matching can't work until an SMS provider exists (verified-only,
-- see 20260827140000), and even then it has a cold-start problem: nobody
-- is findable until they've added and verified a number. Email is on every
-- account by construction, so matching on it makes contact sync useful on
-- day one.
--
-- WHY THIS COLUMN IS ON users, WHEN phone DELIBERATELY WASN'T:
--   users carries "Authenticated users can read all profiles", so anything
--   here is readable by every signed-in user. That was disqualifying for a
--   phone number. It's a non-issue for an email hash, because users.email
--   itself is already readable to the same audience -- the existing
--   EmailSearch feature is built on exactly that. A hash of an already-
--   readable column exposes strictly nothing new.
--
-- GENERATED rather than trigger-maintained: it cannot drift from email,
-- needs no backfill (existing rows are computed by the ALTER itself), and
-- is impossible for any client to write.
--
-- Normalization must match the client's: lower(trim(email)). Mismatched
-- casing = missed matches, the same failure mode as phone formatting.
-- ============================================================

alter table public.users
  add column if not exists email_sha256 text
  generated always as (
    encode(extensions.digest(lower(btrim(email)), 'sha256'), 'hex')
  ) stored;

-- The match lookup is `where email_sha256 = any($1)`.
create index if not exists idx_users_email_sha256 on public.users(email_sha256);
