-- ============================================================
-- RLS Hardening for Client-Direct Access
-- ============================================================
-- Prepares the security perimeter for the mobile migration, where
-- clients talk directly to Supabase and RLS is the only authorization.
--
-- Addresses findings C1-C4 (Critical) and M1-M2 (Medium) from
-- docs/rls-audit.md. Also adds SECURITY DEFINER functions to replace
-- admin-client operations that the mobile client cannot perform.
--
-- Account deletion (M3) is intentionally deferred to Phase 3.
-- ============================================================

-- ----------------------------------------------------------------------
-- C1. invite_links: restrict SELECT to owner; expose redemption via function
-- ----------------------------------------------------------------------
-- Previously any authenticated user could enumerate all invite tokens.

drop policy if exists "Users can read any invite link by token" on public.invite_links;

create policy "Users can read their own invite link"
  on public.invite_links for select
  using (auth.uid() = user_id);

create or replace function public.redeem_invite_link(invite_token uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  inviter_id uuid;
  caller_id uuid;
  existing_row record;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return json_build_object('status', 'unauthenticated');
  end if;

  select user_id into inviter_id from public.invite_links where token = invite_token;
  if inviter_id is null then
    return json_build_object('status', 'invalid');
  end if;

  if inviter_id = caller_id then
    return json_build_object('status', 'self');
  end if;

  select id, status into existing_row
    from public.friendships
    where (requester_id = caller_id and addressee_id = inviter_id)
       or (requester_id = inviter_id and addressee_id = caller_id)
    limit 1;

  if existing_row.status = 'accepted' then
    return json_build_object('status', 'already_friends', 'inviter_id', inviter_id);
  end if;

  if existing_row.id is not null then
    update public.friendships
      set status = 'accepted', accepted_at = now()
      where id = existing_row.id;
  else
    insert into public.friendships (requester_id, addressee_id, status, accepted_at)
      values (caller_id, inviter_id, 'accepted', now());
  end if;

  return json_build_object('status', 'success', 'inviter_id', inviter_id);
end;
$$;

revoke all on function public.redeem_invite_link(uuid) from public;
grant execute on function public.redeem_invite_link(uuid) to authenticated;

-- ----------------------------------------------------------------------
-- C2. storage.objects: scope avatar bucket operations to owner's folder
-- ----------------------------------------------------------------------
-- Previously any authenticated user could overwrite any other user's avatar.
-- Avatar paths are always "<user_id>/avatar" (see profile/actions.ts).

drop policy if exists "Authenticated users can upload to avatars" on storage.objects;
drop policy if exists "Authenticated users can update avatars" on storage.objects;

create policy "Users can upload to their own avatar folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update their own avatar folder"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete from their own avatar folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------
-- C3. events: clamp source on INSERT/UPDATE, add with check to UPDATE
-- ----------------------------------------------------------------------
-- Prevents a user from creating or promoting rows into the ticketmaster/nyc_gov
-- feeds (which are meant to come from crons via service role) and from
-- disowning their own events by setting created_by to null.

drop policy if exists "Users can create events" on public.events;
drop policy if exists "Users can update their own events" on public.events;

create policy "Users can create events"
  on public.events for insert
  with check (
    auth.uid() = created_by
    and source = 'user_created'
  );

create policy "Users can update their own events"
  on public.events for update
  using (auth.uid() = created_by)
  with check (
    auth.uid() = created_by
    and source = 'user_created'
  );

-- ----------------------------------------------------------------------
-- C4. friendships: add with check to UPDATE, clamp allowed status
-- ----------------------------------------------------------------------
-- Prevents the addressee from reassigning requester_id/addressee_id or
-- setting arbitrary status enum values.

drop policy if exists "Addressee can accept or decline" on public.friendships;

create policy "Addressee can accept or decline"
  on public.friendships for update
  using (auth.uid() = addressee_id)
  with check (
    auth.uid() = addressee_id
    and status in ('pending', 'accepted')
  );

-- ----------------------------------------------------------------------
-- M1. series: add with check to UPDATE
-- ----------------------------------------------------------------------

drop policy if exists "Users can update their own series" on public.series;

create policy "Users can update their own series"
  on public.series for update
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

-- ----------------------------------------------------------------------
-- M2. users: add with check to UPDATE
-- ----------------------------------------------------------------------

drop policy if exists "Users can update their own profile" on public.users;

create policy "Users can update their own profile"
  on public.users for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ----------------------------------------------------------------------
-- M4a. get_friend_and_fof_user_ids: FoF traversal without admin client
-- ----------------------------------------------------------------------
-- Replaces lib/friend-graph.ts:getFriendAndFofUserIds. Returns one row per
-- friend or fof with a relation label. Client can filter by relation.
-- Only returns fofs whose bridging friend has is_bridge = true.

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
    where f.fof_id != caller_id
      and f.fof_id not in (select friend_id from my_friends);
end;
$$;

revoke all on function public.get_friend_and_fof_user_ids() from public;
grant execute on function public.get_friend_and_fof_user_ids() to authenticated;

-- ----------------------------------------------------------------------
-- M4b. get_mutual_friends: mutuals with a stranger without admin client
-- ----------------------------------------------------------------------
-- Replaces the admin-client query in friends/[id]/page.tsx.
-- RLS hides the target's friendships from the caller, so SECURITY DEFINER
-- is used to compute the intersection server-side.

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
    )
    select f.friend_id as user_id
    from my_friends f
    where f.friend_id in (select friend_id from their_friends);
end;
$$;

revoke all on function public.get_mutual_friends(uuid) from public;
grant execute on function public.get_mutual_friends(uuid) to authenticated;
