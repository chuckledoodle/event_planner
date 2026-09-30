-- ============================================================
-- event_invite_preview: anon-callable event card for share links
-- ============================================================
-- Backs /events/<id>[?invite=<token>], the landing page for an event link
-- sent to someone who may not have the app. Events RLS needs a session, so
-- the page reads through this instead. Anon-callable on purpose.
--
-- What it reveals, and to whom:
--   * Without a token: curated events and public user-created events only,
--     the same fields the in-app card shows. Nothing about people.
--   * With a valid invite token (holder = the person it was texted to):
--     also the inviter's own friends-only/FOF events, the inviter's name +
--     photo + RSVP, and a COUNT of the inviter's friends going. Counts
--     only, never names, and only once the inviter has RSVP'd themselves
--     (decided 2026-09-30). The inviter's id is not returned.
-- Hidden events return null. Past/cancelled ones return with `cancelled`
-- and `date` set; the page decides what to say.
-- ============================================================

create or replace function public.event_invite_preview(event_id uuid, invite_token uuid default null)
returns json
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  -- Scalars, not a `record`/rowtype: an unassigned record can't be
  -- referenced (55000) and the no-token path never assigns one.
  inviter_id uuid;
  inviter_name text;
  inviter_photo text;
  invite_expires timestamptz;
  invite_redeemed uuid;
  ev public.events%rowtype;
  inviter_rsvp text;
  friends_going integer;
begin
  if invite_token is not null then
    select u.id, u.name, u.profile_photo_url, il.expires_at, il.redeemed_by
      into inviter_id, inviter_name, inviter_photo, invite_expires, invite_redeemed
      from public.invite_links il
      join public.users u on u.id = il.user_id
      where il.token = invite_token;
  end if;

  select * into ev from public.events e
    where e.id = event_invite_preview.event_id
      and e.hidden_at is null
      and (
        e.source <> 'user_created'
        or e.visibility = 'public'
        or (inviter_id is not null and e.created_by = inviter_id)
      );
  if ev.id is null then
    return null;
  end if;

  if inviter_id is not null then
    select ei.status::text into inviter_rsvp
      from public.event_interests ei
      where ei.event_id = ev.id and ei.user_id = inviter_id;

    if inviter_rsvp is not null then
      select count(*) into friends_going
        from public.event_interests ei
        where ei.event_id = ev.id
          and ei.status = 'going'
          and ei.user_id <> inviter_id
          and ei.user_id in (
            select case when f.requester_id = inviter_id then f.addressee_id else f.requester_id end
              from public.friendships f
              where f.status = 'accepted'
                and (f.requester_id = inviter_id or f.addressee_id = inviter_id)
          );
    end if;
  end if;

  return json_build_object(
    'id', ev.id,
    'title', ev.title,
    'description', ev.description,
    'date', ev.date,
    'venue_name', ev.venue_name,
    'neighborhood', ev.neighborhood,
    'borough', ev.borough,
    'street_address', ev.street_address,
    'cover_image_url', ev.cover_image_url,
    'external_url', ev.external_url,
    'source', ev.source,
    'admission_type', ev.admission_type,
    'cancelled', ev.cancelled_at is not null,
    'inviter', case when inviter_id is null then null else json_build_object(
      'name', inviter_name,
      'profile_photo_url', inviter_photo,
      'rsvp', inviter_rsvp,
      'friends_going_count', friends_going,
      'expired', invite_expires is not null and invite_expires < now(),
      'redeemed', invite_redeemed is not null
    ) end
  );
end;
$$;

revoke all on function public.event_invite_preview(uuid, uuid) from public;
grant execute on function public.event_invite_preview(uuid, uuid) to anon, authenticated;

-- ------------------------------------------------------------
-- get_or_create_invite_token: the share sheet's generic token
-- ------------------------------------------------------------
-- Clients lost INSERT on invite_links in the 2026-09-11 hardening (rows
-- are minted by SECURITY DEFINER RPCs only), so the share sheet asks for
-- its generic row here. One per user (partial unique index); reused
-- forever, same as the profile share link.
create or replace function public.get_or_create_invite_token()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result uuid;
begin
  if caller is null then
    raise exception 'unauthenticated';
  end if;
  select token into result
    from public.invite_links
    where user_id = caller and target_phone_sha256 is null;
  if result is null then
    insert into public.invite_links (user_id)
      values (caller)
      on conflict (user_id) where target_phone_sha256 is null do update
        set user_id = excluded.user_id
      returning token into result;
  end if;
  return result;
end;
$$;

revoke all on function public.get_or_create_invite_token() from public;
grant execute on function public.get_or_create_invite_token() to authenticated;
