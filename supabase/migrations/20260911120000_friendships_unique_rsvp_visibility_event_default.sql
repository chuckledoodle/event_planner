-- ============================================================
-- Data integrity + privacy (from the 2026-09-10 two-phone TestFlight test)
-- ============================================================
-- 1. friendships: one row per pair in either direction, and no
--    self-requests. Three client paths inserted without checking, so the
--    same pair could hold two pending rows (both rendered, both accepted).
--    The unique index FAILS if duplicates exist -- dedupe first, on purpose.
-- 2. event_interests: SELECT was blanket (any signed-in user), so the event
--    sheet listed strangers and a client could dump every RSVP, including
--    ones on friends-only events. Now: own rows + friends + friends-of-
--    friends via get_friend_and_fof_user_ids() (marked STABLE so the
--    planner evaluates it once per query, not per row). Discover's
--    popularity score needs counts across everyone, so event_rsvp_counts()
--    returns aggregates only.
-- 3. events.visibility: column default was 'public' (sync functions set it
--    explicitly; only an insert that forgot the column got public). Default
--    is now 'friends_only', and user_created events may not be public. The
--    Public option leaves the create sheet in the client follow-up.
-- ============================================================

-- 1. friendships ------------------------------------------------------------
create unique index if not exists friendships_pair_unique
  on public.friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  );

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'friendships_no_self'
  ) then
    alter table public.friendships
      add constraint friendships_no_self check (requester_id <> addressee_id);
  end if;
end $$;

-- 2. event_interests visibility ---------------------------------------------
alter function public.get_friend_and_fof_user_ids() stable;

drop policy if exists "Authenticated users can read event interests" on public.event_interests;

create policy event_interests_read_network on public.event_interests
  for select
  using (
    user_id = auth.uid()
    or user_id in (select f.user_id from public.get_friend_and_fof_user_ids() f)
  );

create or replace function public.event_rsvp_counts(event_ids uuid[])
returns table(event_id uuid, rsvp_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select ei.event_id, count(*)::bigint
  from public.event_interests ei
  where ei.event_id = any(event_ids)
  group by ei.event_id
$$;

revoke all on function public.event_rsvp_counts(uuid[]) from public;
grant execute on function public.event_rsvp_counts(uuid[]) to authenticated;

-- 3. events visibility default ----------------------------------------------
alter table public.events
  alter column visibility set default 'friends_only';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_user_created_not_public'
  ) then
    alter table public.events
      add constraint events_user_created_not_public
      check (source <> 'user_created' or visibility <> 'public');
  end if;
end $$;
