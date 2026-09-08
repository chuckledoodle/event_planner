-- ============================================================
-- Targeted invites: preview for landing pages; tap-redeem refuses them
-- ============================================================
-- A phone-targeted invite proves ownership of a number, so it must only be
-- redeemed through redeem-phone-invite (token + matching number). The
-- generic tap-to-connect RPC therefore refuses targeted rows with
-- 'phone_required'; the client stashes the token and the phone step
-- finishes the job.
--
-- invite_preview lets the /invite/<token> web landing page (and the
-- in-app welcome) show who is inviting before sign-in. Anon-callable on
-- purpose; it reveals only the inviter's name + photo to a holder of the
-- token, which is what the SMS already said.
-- ============================================================

create or replace function public.redeem_invite_link(invite_token uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  inviter_id uuid;
  target_hash text;
  caller_id uuid;
  existing_row record;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return json_build_object('status', 'unauthenticated');
  end if;

  select user_id, target_phone_sha256 into inviter_id, target_hash
    from public.invite_links where token = invite_token;
  if inviter_id is null then
    return json_build_object('status', 'invalid');
  end if;

  if target_hash is not null then
    return json_build_object('status', 'phone_required', 'inviter_id', inviter_id);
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

create or replace function public.invite_preview(invite_token uuid)
returns json
language sql
security definer
set search_path = ''
stable
as $$
  select json_build_object(
    'name', u.name,
    'profile_photo_url', u.profile_photo_url,
    'kind', case when il.target_phone_sha256 is null then 'generic' else 'phone' end,
    'expired', il.expires_at is not null and il.expires_at < now(),
    'redeemed', il.redeemed_by is not null
  )
  from public.invite_links il
  join public.users u on u.id = il.user_id
  where il.token = invite_token;
$$;

revoke all on function public.invite_preview(uuid) from public;
grant execute on function public.invite_preview(uuid) to anon, authenticated;
