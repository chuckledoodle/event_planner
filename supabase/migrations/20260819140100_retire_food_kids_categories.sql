-- ============================================================
-- Retire the 'food' and 'kids' categories
-- ============================================================
-- The app is refocusing on 20s–30s "bring a friend" events:
--   - food/drink is dropped as a top-level category for now; the few existing
--     'food' events are folded into 'community' so they aren't lost.
--   - kids/family programming is out of scope and is thrown out at ingest going
--     forward (see isKidFamilyEvent in the sync functions); existing 'kids'
--     rows are deleted here.
--
-- 'food' and 'kids' remain as (now-unused) enum values — Postgres can't drop
-- enum values without recreating the type. They're removed from the
-- EventCategory TS unions, the keyword classifier, and the CATEGORIES UI so
-- nothing assigns or shows them.
-- ============================================================

update public.events set category = 'community' where category = 'food';
delete from public.events where category = 'kids';
