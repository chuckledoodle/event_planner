-- RSVPs are for upcoming events only (2026-09-19, Chuck: a friend marked
-- Going on a week-old event from a profile card; "should never happen").
--
-- Before: one FOR ALL policy, `auth.uid() = user_id`, so the DB accepted a
-- Going / Interested on any event the user could name. After: insert and
-- update also require the event's start time to be in the future. Select
-- is unchanged (its own policy). Delete stays owner-only with no date
-- check so nobody is trapped with a row they can't remove. Existing past
-- rows are untouched: History and the closeness ranking read them.
--
-- The check runs SECURITY DEFINER so it doesn't depend on the caller's
-- read access to the event row (events RLS is visibility-scoped).

create or replace function public.event_is_upcoming(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = target and e.date >= now()
  )
$$;

revoke all on function public.event_is_upcoming(uuid) from public;
grant execute on function public.event_is_upcoming(uuid) to authenticated;

drop policy if exists "Users can manage their own event interests" on public.event_interests;

create policy event_interests_owner_insert on public.event_interests
  for insert to authenticated
  with check (auth.uid() = user_id and public.event_is_upcoming(event_id));

create policy event_interests_owner_update on public.event_interests
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.event_is_upcoming(event_id));

create policy event_interests_owner_delete on public.event_interests
  for delete to authenticated
  using (auth.uid() = user_id);
