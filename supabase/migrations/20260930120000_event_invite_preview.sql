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
  inviter public.users%rowtype;
  invite record;
  ev public.events%rowtype;
  inviter_rsvp text;
  friends_going integer;
begin
  if invite_token is not null then
    select il.user_id, il.expires_at, il.redeemed_by into invite
      from public.invite_links il
      where il.token = invite_token;
    if invite.user_id is not null then
      select * into inviter from public.users u where u.id = invite.user_id;
    end if;
  end if;

  select * into ev from public.events e
    where e.id = event_invite_preview.event_id
      and e.hidden_at is null
      and (
        e.source <> 'user_created'
        or e.visibility = 'public'
        or (inviter.id is not null and e.created_by = inviter.id)
      );
  if ev.id is null then
    return null;
  end if;

  if inviter.id is not null then
    select ei.status::text into inviter_rsvp
      from public.event_interests ei
      where ei.event_id = ev.id and ei.user_id = inviter.id;

    if inviter_rsvp is not null then
      select count(*) into friends_going
        from public.event_interests ei
        where ei.event_id = ev.id
          and ei.status = 'going'
          and ei.user_id <> inviter.id
          and ei.user_id in (
            select case when f.requester_id = inviter.id then f.addressee_id else f.requester_id end
              from public.friendships f
              where f.status = 'accepted'
                and (f.requester_id = inviter.id or f.addressee_id = inviter.id)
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
    'inviter', case when inviter.id is null then null else json_build_object(
      'name', inviter.name,
      'profile_photo_url', inviter.profile_photo_url,
      'rsvp', inviter_rsvp,
      'friends_going_count', friends_going,
      'expired', invite.expires_at is not null and invite.expires_at < now(),
      'redeemed', invite.redeemed_by is not null
    ) end
  );
end;
$$;

revoke all on function public.event_invite_preview(uuid, uuid) from public;
grant execute on function public.event_invite_preview(uuid, uuid) to anon, authenticated;
