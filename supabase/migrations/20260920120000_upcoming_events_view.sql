-- One definition of "upcoming" (2026-09-20, Chuck). Until now every screen
-- and the RSVP policy each spelled out `date >= now()`; the friend card
-- missed it and a friend RSVP'd to a week-old event. Clients that want
-- plans read this view; History and closeness keep reading `events`
-- because they want the past. Changing what "upcoming" means (a grace
-- window, an end time) is now an edit here and nowhere else.
--
-- Time only. Hidden / cancelled stay per-screen on purpose: Discover
-- hides them, My Plans shows a badge.
--
-- security_invoker: the caller's events RLS applies through the view.

create or replace view public.upcoming_events
with (security_invoker = true)
as
  select * from public.events
   where date >= now();

grant select on public.upcoming_events to anon, authenticated, service_role;

-- The RSVP write policy (20260919120000) uses the same definition.
create or replace function public.event_is_upcoming(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.upcoming_events where id = target)
$$;
