-- ============================================================
-- Privacy hardening (data-model audit, 2026-09-11)
-- ============================================================
-- Every table inherits GRANT ALL to anon/authenticated from the project's
-- default privileges, so RLS is the only fence. This migration closes the
-- gaps the audit found that are safe for 1.0.1 clients still in the wild:
--
-- A. Blocks were enforced only inside the feed RPCs. A blocked user could
--    still friend-request or share-with their blocker (and fire a push).
--    is_blocked_either_way() is SECURITY DEFINER because user_blocks is
--    blocker-only readable, so a policy subquery could not see "they
--    blocked me".
-- B. event_shares: any user could share to any user. Recipient must now be
--    a direct friend. The recipient's UPDATE is narrowed to read_at.
-- C. users.email was client-writable: a user could set someone else's
--    address and be matched to that person's contacts via email_sha256.
--    Clients may now update only the profile fields they actually edit;
--    email follows auth.users (which requires a confirmation link to
--    change) through a trigger.
-- D. notification_tokens: a device token stayed bound to a signed-out
--    account. Tokens are unique across users; a BEFORE INSERT trigger
--    reclaims the token for the inserting user so the existing
--    upsert(onConflict user_id,token) in 1.0.1 keeps working.
-- E. invite_links: drop the legacy FOR ALL policy (clients could mint rows
--    directly, bypassing create_phone_invite). RPCs are SECURITY DEFINER.
-- F. event_ingest_queue: revoke client grants (RLS on, zero policies).
-- G. series: blanket read -> seeded (slug / no creator), own, or a friend's.
--    Embedded series on an event the caller can't match come back null.
--
-- Deferred on purpose (needs a client that no longer selects it, else 1.0.1
-- friends lists break): column-level revoke of users.email / email_sha256 /
-- last_seen_at for SELECT. Tracked in docs/status.md.
-- ============================================================

-- A. blocks ------------------------------------------------------------------
create or replace function public.is_blocked_either_way(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = other)
       or (b.blocker_id = other and b.blocked_id = auth.uid())
  )
$$;
revoke all on function public.is_blocked_either_way(uuid) from public;
grant execute on function public.is_blocked_either_way(uuid) to authenticated;

drop policy if exists "Users can send friend requests" on public.friendships;
create policy friendships_requester_insert on public.friendships
  for insert to authenticated
  with check (
    auth.uid() = requester_id
    and not public.is_blocked_either_way(addressee_id)
  );

-- B. event_shares --------------------------------------------------------------
drop policy if exists event_shares_sender_insert on public.event_shares;
create policy event_shares_sender_insert on public.event_shares
  for insert to authenticated
  with check (
    auth.uid() = sender_id
    and recipient_id in (select public.friend_ids_of_viewer())
    and not public.is_blocked_either_way(recipient_id)
  );

revoke update on table public.event_shares from anon, authenticated;
grant update (read_at) on table public.event_shares to authenticated;

-- C. users.email ---------------------------------------------------------------
revoke update on table public.users from anon, authenticated;
grant update (name, bio, profile_photo_url, is_bridge, is_discoverable)
  on table public.users to authenticated;

create or replace function public.sync_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.users set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.sync_user_email();

-- D. notification_tokens ---------------------------------------------------------
create or replace function public.claim_notification_token()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notification_tokens
    where token = new.token and user_id <> new.user_id;
  return new;
end;
$$;

drop trigger if exists notification_tokens_claim on public.notification_tokens;
create trigger notification_tokens_claim
  before insert on public.notification_tokens
  for each row execute function public.claim_notification_token();

create unique index if not exists notification_tokens_token_unique
  on public.notification_tokens (token);

-- E. invite_links ----------------------------------------------------------------
drop policy if exists "Users can manage their own invite link" on public.invite_links;
revoke insert, update, delete on table public.invite_links from anon, authenticated;

-- F. event_ingest_queue ------------------------------------------------------------
revoke all on table public.event_ingest_queue from anon, authenticated;

-- G. series ------------------------------------------------------------------------
drop policy if exists "Authenticated users can read all series" on public.series;
create policy series_read_scoped on public.series
  for select to authenticated
  using (
    created_by is null
    or slug is not null
    or created_by = auth.uid()
    or created_by in (select public.friend_ids_of_viewer())
  );
