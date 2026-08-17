-- ============================================================
-- Drop unused price columns; add admission_type + visibility
-- ============================================================
-- Price columns (added yesterday) were never wired to a consumer and don't
-- express the full signal we actually care about — walk-in vs reserve vs
-- ticket_paid captures more of what a user needs to know than a numeric
-- range does. Cost nuance will live in a future `cost_note` text field.
--
-- Admission type: nullable — many rows won't have it populated until ingest
-- paths are updated. Enum values:
--   walk_in     — show up at the door; no ticket needed
--   reserve     — free but need to grab a ticket in advance (Whitney free
--                 Fridays, Brooklyn Museum First Saturdays)
--   ticket_paid — pay to attend
--
-- Visibility: NOT NULL, default 'public'. Ingested rows (all curated
-- sources) are public. User-created rows are opt-in scoped:
--   friends_only        — only the creator's direct friends see it (default
--                         for new user_created after client update)
--   friends_of_friends  — friends + FoFs
--   public              — anyone can see (opt-in for public events)
--
-- This migration adds the column but does NOT rewrite RLS. Enforcement of
-- visibility comes in a follow-up migration. Existing user_created rows
-- are set to 'friends_only' here so the label lines up with intent once
-- RLS is tightened.
-- ============================================================

-- Drop the price columns first (no consumers today).
alter table public.events
  drop column if exists price_min,
  drop column if exists price_max,
  drop column if exists price_currency;

-- Create the two new enums.
do $$ begin
  create type public.event_admission_type as enum ('walk_in', 'reserve', 'ticket_paid');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.event_visibility as enum ('friends_only', 'friends_of_friends', 'public');
exception when duplicate_object then null;
end $$;

-- Add the columns.
alter table public.events
  add column if not exists admission_type public.event_admission_type,
  add column if not exists visibility public.event_visibility not null default 'public';

-- Label existing user_created rows for the future RLS enforcement.
update public.events
  set visibility = 'friends_only'
  where source = 'user_created' and visibility = 'public';
