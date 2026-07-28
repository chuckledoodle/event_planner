-- Restore the (source, external_id) unique constraint dropped in 20260530013554.
-- It was assumed redundant with the partial unique index events_source_external_id_idx,
-- but PostgreSQL's ON CONFLICT (source, external_id) does not match a partial unique index,
-- which broke the cron upserts in sync-ticketmaster-events and sync-nyc-gov-events.

alter table public.events
  add constraint events_source_external_id_key unique (source, external_id);
