-- ============================================================
-- Push notification infrastructure
-- ============================================================
-- 1. notification_tokens: per-device Expo push tokens
-- 2. users.last_seen_at: track when user was last active, so backend
--    can decide whether to send push (skip if active) or batch it
-- 3. send-push dispatch RPC + triggers on event_shares, friendships,
--    event_interests that call the generic notify Edge Function
-- ============================================================

-- Uses existing vault secrets `supabase_url` and `anon_key` (set up in
-- migration 20260803140000_pg_cron_schedule_sync_edge_functions.sql).
-- Anon key is sufficient auth for the Edge Function endpoints; the
-- functions themselves use SUPABASE_SERVICE_ROLE_KEY internally to
-- bypass RLS when they need to look up tokens across users.

-- 1. notification_tokens ---------------------------------------------------

create table if not exists public.notification_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token text not null,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  unique(user_id, token)
);

create index if not exists idx_notification_tokens_user on public.notification_tokens(user_id);

alter table public.notification_tokens enable row level security;

-- Owner-only. Users manage their own tokens (upsert on registration,
-- delete on sign-out or when Expo reports the token as invalid).
create policy "notification_tokens_owner_select" on public.notification_tokens
  for select to authenticated using (auth.uid() = user_id);
create policy "notification_tokens_owner_insert" on public.notification_tokens
  for insert to authenticated with check (auth.uid() = user_id);
create policy "notification_tokens_owner_update" on public.notification_tokens
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "notification_tokens_owner_delete" on public.notification_tokens
  for delete to authenticated using (auth.uid() = user_id);

-- 2. users.last_seen_at ---------------------------------------------------

alter table public.users
  add column if not exists last_seen_at timestamptz;

-- 3. Trigger wiring -------------------------------------------------------
-- Each trigger uses pg_net.http_post to invoke a dedicated Edge Function
-- that formats the notification and calls send-push. Trigger fires
-- non-blocking (pg_net is async) so DB writes aren't slowed by push
-- delivery latency.

create or replace function public.trigger_notify_share()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/notify-share',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    body := jsonb_build_object('share_id', NEW.id)
  );
  return NEW;
end;
$$;

create or replace function public.trigger_notify_friend_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only fire for new pending requests, not accepted (which is an UPDATE).
  if NEW.status <> 'pending' then return NEW; end if;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/notify-friend-request',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    body := jsonb_build_object('friendship_id', NEW.id)
  );
  return NEW;
end;
$$;

create or replace function public.trigger_notify_rsvp_to_my_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator_id uuid;
begin
  -- Only notify the event creator, and skip self-RSVPs (event creator
  -- auto-RSVPs their own event on create).
  select created_by into creator_id from public.events where id = NEW.event_id;
  if creator_id is null or creator_id = NEW.user_id then return NEW; end if;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/notify-rsvp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    body := jsonb_build_object('event_id', NEW.event_id, 'rsvp_user_id', NEW.user_id, 'creator_id', creator_id)
  );
  return NEW;
end;
$$;

drop trigger if exists on_event_shares_notify on public.event_shares;
create trigger on_event_shares_notify
  after insert on public.event_shares
  for each row execute function public.trigger_notify_share();

drop trigger if exists on_friendships_notify on public.friendships;
create trigger on_friendships_notify
  after insert on public.friendships
  for each row execute function public.trigger_notify_friend_request();

drop trigger if exists on_event_interests_notify on public.event_interests;
create trigger on_event_interests_notify
  after insert on public.event_interests
  for each row execute function public.trigger_notify_rsvp_to_my_event();
