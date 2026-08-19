-- ============================================================
-- Add 'viewcy' to event_source enum
-- ============================================================
-- Viewcy (viewcy.com) is the ticketing/listing platform for a cluster of NYC
-- acoustic / jazz / world / cabaret rooms (Barbès, The Red Pavilion, Close Up,
-- Jalopy, The Green Room PLG). One source ingests many venues — each org page
-- server-renders its full event catalog (with coordinates) as an RSC payload.
--
-- Standalone ALTER (Postgres forbids using a new enum value in the same
-- transaction that adds it).
-- ============================================================

alter type public.event_source add value if not exists 'viewcy';
