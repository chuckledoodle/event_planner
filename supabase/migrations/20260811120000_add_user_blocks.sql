-- ============================================================
-- Add user_blocks table + wire it into FoF / mutual-friend traversal
-- ============================================================
-- Blocking is bidirectional in effect: if A blocks B, neither A nor B
-- appear in the other's friend graph. This is the standard behavior for
-- social apps and required for Apple Guideline 1.2 compliance.
--
-- Scope for MVP:
--   - Blocked users don't appear in each other's direct friend / FoF lists
--   - Blocked users don't appear in mutuals (get_mutual_friends)
--   - Blocked users are hidden from attendee visibility via the friend
--     graph exclusion (since attendee fetches join on user visibility)
--
-- Not yet in scope (revisit if needed):
--   - Event RLS filter by created_by ∉ blocks (blocked users' events could
--     still surface if another non-blocked friend RSVPs to them)
--   - Auto-remove existing friendship on block (users can also unfriend)
-- ============================================================

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(blocker_id, blocked_id),
  check (blocker_id != blocked_id)
);

create index if not exists idx_user_blocks_blocker on public.user_blocks(blocker_id);
create index if not exists idx_user_blocks_blocked on public.user_blocks(blocked_id);

alter table public.user_blocks enable row level security;

-- Only the blocker can see / manage their own blocks. The blocked user
-- cannot detect being blocked (standard privacy expectation).
create policy "user_blocks_own_select" on public.user_blocks
  for select to authenticated
  using (auth.uid() = blocker_id);

create policy "user_blocks_own_insert" on public.user_blocks
  for insert to authenticated
  with check (auth.uid() = blocker_id);

create policy "user_blocks_own_delete" on public.user_blocks
  for delete to authenticated
  using (auth.uid() = blocker_id);

-- ----------------------------------------------------------------------
-- Update get_friend_and_fof_user_ids to exclude blocks bidirectionally.
-- Filters both direct friends and FoFs against the union of "I blocked X"
-- and "X blocked me". Both sides drop out of each other's graphs.
-- ----------------------------------------------------------------------
create or replace function public.get_friend_and_fof_user_ids()
returns table(user_id uuid, relation text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return;
  end if;

  return query
    with my_friends as (
      select case
        when requester_id = caller_id then addressee_id
        else requester_id
      end as friend_id
      from public.friendships
      where status = 'accepted'
        and (requester_id = caller_id or addressee_id = caller_id)
    ),
    my_blocks as (
      select blocked_id as other_id from public.user_blocks where blocker_id = caller_id
      union
      select blocker_id as other_id from public.user_blocks where blocked_id = caller_id
    ),
    bridging_friends as (
      select f.friend_id
      from my_friends f
      join public.users u on u.id = f.friend_id
      where u.is_bridge = true
        and f.friend_id not in (select other_id from my_blocks)
    ),
    fofs as (
      select distinct case
        when fs.requester_id in (select friend_id from bridging_friends) then fs.addressee_id
        else fs.requester_id
      end as fof_id
      from public.friendships fs
      where fs.status = 'accepted'
        and (
          fs.requester_id in (select friend_id from bridging_friends)
          or fs.addressee_id in (select friend_id from bridging_friends)
        )
    )
    select mf.friend_id as user_id, 'friend'::text as relation
    from my_friends mf
    where mf.friend_id not in (select other_id from my_blocks)
    union all
    select f.fof_id as user_id, 'fof'::text as relation
    from fofs f
    join public.users u on u.id = f.fof_id
    where f.fof_id != caller_id
      and f.fof_id not in (select friend_id from my_friends)
      and f.fof_id not in (select other_id from my_blocks)
      and u.is_discoverable = true;
end;
$$;

revoke all on function public.get_friend_and_fof_user_ids() from public;
grant execute on function public.get_friend_and_fof_user_ids() to authenticated;

-- ----------------------------------------------------------------------
-- Update get_mutual_friends to exclude blocks bidirectionally.
-- The caller shouldn't see mutuals involving blocked users on either side.
-- ----------------------------------------------------------------------
create or replace function public.get_mutual_friends(target_user_id uuid)
returns table(user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null or target_user_id = caller_id then
    return;
  end if;

  return query
    with my_friends as (
      select case
        when requester_id = caller_id then addressee_id
        else requester_id
      end as friend_id
      from public.friendships
      where status = 'accepted'
        and (requester_id = caller_id or addressee_id = caller_id)
    ),
    their_friends as (
      select case
        when requester_id = target_user_id then addressee_id
        else requester_id
      end as friend_id
      from public.friendships
      where status = 'accepted'
        and (requester_id = target_user_id or addressee_id = target_user_id)
    ),
    my_blocks as (
      select blocked_id as other_id from public.user_blocks where blocker_id = caller_id
      union
      select blocker_id as other_id from public.user_blocks where blocked_id = caller_id
    )
    select f.friend_id as user_id
    from my_friends f
    where f.friend_id in (select friend_id from their_friends)
      and f.friend_id not in (select other_id from my_blocks);
end;
$$;

revoke all on function public.get_mutual_friends(uuid) from public;
grant execute on function public.get_mutual_friends(uuid) to authenticated;
