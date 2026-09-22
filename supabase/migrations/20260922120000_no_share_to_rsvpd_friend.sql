-- A share is a nudge to look at an event; a friend who is already Going or
-- Interested has looked (2026-09-22, Chuck). The insert policy now refuses
-- a share to a recipient with an RSVP on that event. The share sheet shows
-- the friend's status instead of a checkbox, so this is the backstop.
--
-- SECURITY DEFINER helper so the check doesn't depend on the sender's read
-- access to event_interests (network-scoped on prod).

create or replace function public.has_rsvp(target_user uuid, target_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_interests i
    where i.user_id = target_user and i.event_id = target_event
  )
$$;

revoke all on function public.has_rsvp(uuid, uuid) from public;
grant execute on function public.has_rsvp(uuid, uuid) to authenticated;

drop policy if exists event_shares_sender_insert on public.event_shares;
create policy event_shares_sender_insert on public.event_shares
  for insert to authenticated
  with check (
    auth.uid() = sender_id
    and recipient_id in (select public.friend_ids_of_viewer())
    and not public.is_blocked_either_way(recipient_id)
    and not public.has_rsvp(recipient_id, event_id)
  );
