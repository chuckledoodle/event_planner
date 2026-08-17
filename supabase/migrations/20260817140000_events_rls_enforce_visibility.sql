-- ============================================================
-- Enforce event visibility via RLS
-- ============================================================
-- Previously: any authenticated user could SELECT any event row (the whole
-- events table was effectively public to signed-in users). That meant a
-- stranger could see any user-created event, and click through to the host.
--
-- Now: layered SELECT policy that gates user_created events by their
-- visibility field, while curated sources (Ticketmaster, NYC.gov, and any
-- future atlas_curated source) remain visible to everyone signed in.
--
-- Allowed to SELECT an event when ANY of:
--   1. source <> 'user_created'  -- curated events are public
--   2. visibility = 'public'      -- user-created, opted into public
--   3. created_by = auth.uid()    -- your own events, always
--   4. visibility = 'friends_only' AND caller is a direct friend of creator
--   5. visibility = 'friends_of_friends' AND caller is friend OR FoF
--   6. An event_shares row grants the caller access explicitly
--
-- Note: this policy uses set-returning functions (friend_ids_of_viewer,
-- get_friend_and_fof_user_ids) that Postgres can materialize once per query
-- and hash-lookup per row, avoiding repeated traversals of the friendships
-- graph at scale.
-- ============================================================

-- Helper: direct friends of the current caller as a set. Kept as a
-- SETOF-returning function so the RLS policy can use `IN (SELECT ...)`
-- and let Postgres cache the set per-query.
create or replace function public.friend_ids_of_viewer()
returns setof uuid
language sql
security definer
set search_path = ''
stable
as $$
  select case
    when requester_id = auth.uid() then addressee_id
    else requester_id
  end
  from public.friendships
  where status = 'accepted'
    and (requester_id = auth.uid() or addressee_id = auth.uid());
$$;

revoke all on function public.friend_ids_of_viewer() from public;
grant execute on function public.friend_ids_of_viewer() to authenticated;

-- Replace the permissive read policy with the layered visibility check.
drop policy if exists "Authenticated users can read events" on public.events;

create policy "events_read_by_visibility" on public.events
  for select
  to authenticated
  using (
    source <> 'user_created'
    or visibility = 'public'
    or created_by = auth.uid()
    or (
      visibility = 'friends_only'
      and created_by in (select public.friend_ids_of_viewer())
    )
    or (
      visibility = 'friends_of_friends'
      and created_by in (select user_id from public.get_friend_and_fof_user_ids())
    )
    or exists (
      select 1 from public.event_shares
      where event_id = events.id and recipient_id = auth.uid()
    )
  );
