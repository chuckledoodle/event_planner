-- ============================================================
-- users: column-level SELECT (hide email + hashes + presence from peers)
-- ============================================================
-- RLS filters rows, not columns, and the row policy is "any signed-in user
-- can read every profile" (needed for friend rows, attendees, creators).
-- Until now that made email, email_sha256 and last_seen_at readable by
-- every account. Table-level SELECT is revoked and re-granted on the
-- profile columns clients actually render. Own email comes from the auth
-- session, not this table. Contact matching reads email_sha256 with the
-- service role, unaffected.
--
-- Known cost, accepted 2026-09-11: 1.0.1 clients select `email` on friend
-- rows and will get a permission error on the Friends panel until they
-- update. 1.0.2 no longer selects it.
-- ============================================================

revoke select on table public.users from anon, authenticated;
grant select (id, name, bio, profile_photo_url, is_bridge, is_discoverable, created_at)
  on table public.users to authenticated;
