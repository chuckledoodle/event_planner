-- ============================================================
-- Add 'door' and 'pwyw' to event_admission_type
-- ============================================================
-- The nightlife/comedy/music sourcing wave introduces two admission states
-- the original three-value enum couldn't express:
--   door — no advance ticket; a cover charge is collected at the door
--          (e.g. Barbès: "none actually free")
--   pwyw — pay-what-you-want / suggested tip, walk in (e.g. Ornithology,
--          Bar LunÀtico nightly jazz)
-- Both behave like walk_in for the "Going" button (no ticket gate); they
-- exist so the card can show the right cost label. See lib/sources.ts
-- isTicketed() — deliberately unchanged (still reserve|ticket_paid only).
--
-- Postgres does not allow using a newly-added enum value in the same
-- transaction that adds it, so each ALTER runs standalone.
-- ============================================================

alter type public.event_admission_type add value if not exists 'pwyw';
alter type public.event_admission_type add value if not exists 'door';
