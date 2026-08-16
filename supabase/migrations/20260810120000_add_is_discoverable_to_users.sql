-- ============================================================
-- Add users.is_discoverable + wire it into FoF traversal
-- ============================================================
-- Splits the single is_bridge toggle (which conflated two concerns) into
-- two independent privacy flags:
--
--   is_bridge       — I connect my friends to each other. When true, my
--                     friends who don't know each other can discover each
--                     other through me (they see "via <me>" in FoF lists).
--                     Checked on the bridging friend in the FoF traversal.
--
--   is_discoverable — Others discovering me through mutual friends can see
--                     me. When true, my profile + events appear in the FoF
--                     lists of friends-of-friends. Checked on the target
--                     user in the FoF traversal.
--
-- Both default to true so existing behavior is preserved on migration.
-- ============================================================

alter table public.users
  add column if not exists is_discoverable boolean not null default true;

-- Replace get_friend_and_fof_user_ids to also filter FoFs by the target
-- user's is_discoverable flag. Direct friends are unaffected (this only
-- controls FoF discovery).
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
    bridging_friends as (
      select f.friend_id
      from my_friends f
      join public.users u on u.id = f.friend_id
      where u.is_bridge = true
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
    union all
    select f.fof_id as user_id, 'fof'::text as relation
    from fofs f
    join public.users u on u.id = f.fof_id
    where f.fof_id != caller_id
      and f.fof_id not in (select friend_id from my_friends)
      and u.is_discoverable = true;
end;
$$;

revoke all on function public.get_friend_and_fof_user_ids() from public;
grant execute on function public.get_friend_and_fof_user_ids() to authenticated;
