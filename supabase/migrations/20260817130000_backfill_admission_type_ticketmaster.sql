-- ============================================================
-- Backfill admission_type for existing Ticketmaster rows
-- ============================================================
-- All Ticketmaster events are ticketed by definition (even the free ones —
-- they require grabbing a ticket via TM). Backfilling to 'ticket_paid'
-- lets the app switch the "hide Going + show Get tickets" trigger from
-- source-based (isTicketedSource) to admission-based (isTicketed) without
-- losing coverage on existing rows.
--
-- Sync ingest is being updated in the same PR to set admission_type
-- explicitly on future upserts, so this backfill only needs to run once.
-- ============================================================

update public.events
  set admission_type = 'ticket_paid'
  where source = 'ticketmaster' and admission_type is null;
