-- ============================================================
-- Number-bound invites, profile share links, contact sync log
-- ============================================================
-- Spec: docs/specs/contact-sync-and-friend-discovery.md
--
-- 1. invite_links grows from "one generic share link per user" into
--    "generic link OR a phone-targeted invite". Rows with a null target are
--    the existing generic link and keep their one-per-user guarantee via a
--    partial index; targeted rows are one per (inviter, target hash).
--    Redemption of targeted invites happens in the redeem-phone-invite Edge
--    Function (needs auth.admin), never client-side.
-- 2. profile_links: the /p/<code> share link. Own table, not a users
--    column: users is readable by every signed-in user (see the user_phones
--    migration), which would let anyone enumerate every code and defeat
--    "hide my link". Codes are minted server-side only; clients may flip
--    `enabled` and nothing else (column-level grant).
-- 3. contact_sync_log: one row per match-contacts request, count only --
--    never who matched. Backs the per-user rate limit and "last synced".
--    "New since last sync" is computed on-device from locally kept ids, so
--    the server never holds a who-has-whom graph.
-- ============================================================

-- ------------------------------------------------------------
-- 1. invite_links: phone-targeted invites
-- ------------------------------------------------------------
alter table public.invite_links
  add column if not exists target_phone_sha256 text,
  add column if not exists expires_at timestamptz,
  add column if not exists redeemed_by uuid references public.users(id) on delete set null,
  add column if not exists redeemed_at timestamptz;

alter table public.invite_links drop constraint if exists invite_links_target_hash_format;
alter table public.invite_links
  add constraint invite_links_target_hash_format
  check (target_phone_sha256 is null or target_phone_sha256 ~ '^[0-9a-f]{64}$');

-- One-per-user was the generic link's guarantee; keep it for generic rows
-- only so targeted invites can coexist.
alter table public.invite_links drop constraint if exists invite_links_user_id_key;
create unique index if not exists invite_links_generic_one_per_user
  on public.invite_links (user_id) where target_phone_sha256 is null;
create unique index if not exists invite_links_one_per_target
  on public.invite_links (user_id, target_phone_sha256) where target_phone_sha256 is not null;
create index if not exists idx_invite_links_target
  on public.invite_links (target_phone_sha256) where target_phone_sha256 is not null;

-- Existing policies ("Users can manage/read their own invite link", USING
-- auth.uid() = user_id) already scope targeted rows to the inviter. The
-- redeemer never needs to read the row: the Edge Function does.

-- Mint (or refresh) a targeted invite. Reuses a live unredeemed row,
-- rotates the token on an expired one, refuses to reissue a redeemed one.
create or replace function public.create_phone_invite(target_hash text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  existing record;
  new_token uuid;
  new_expiry timestamptz := now() + interval '14 days';
begin
  if caller is null then
    return json_build_object('status', 'unauthenticated');
  end if;
  if target_hash !~ '^[0-9a-f]{64}$' then
    return json_build_object('status', 'invalid');
  end if;

  select token, expires_at, redeemed_by into existing
    from public.invite_links
    where user_id = caller and target_phone_sha256 = target_hash;

  if existing.token is not null then
    if existing.redeemed_by is not null then
      return json_build_object('status', 'already_redeemed', 'redeemed_by', existing.redeemed_by);
    end if;
    if existing.expires_at > now() then
      return json_build_object('status', 'success', 'token', existing.token, 'expires_at', existing.expires_at);
    end if;
    update public.invite_links
      set token = gen_random_uuid(), expires_at = new_expiry
      where user_id = caller and target_phone_sha256 = target_hash
      returning token into new_token;
    return json_build_object('status', 'success', 'token', new_token, 'expires_at', new_expiry);
  end if;

  insert into public.invite_links (user_id, target_phone_sha256, expires_at)
    values (caller, target_hash, new_expiry)
    returning token into new_token;
  return json_build_object('status', 'success', 'token', new_token, 'expires_at', new_expiry);
end;
$$;

revoke all on function public.create_phone_invite(text) from public;
grant execute on function public.create_phone_invite(text) to authenticated;

-- ------------------------------------------------------------
-- 2. profile_links
-- ------------------------------------------------------------
create table if not exists public.profile_links (
  user_id uuid primary key references public.users(id) on delete cascade,
  code text not null unique,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  rotated_at timestamptz not null default now(),
  constraint profile_links_code_format check (code ~ '^[A-Za-z0-9]{16,}$')
);

alter table public.profile_links enable row level security;

create policy "profile_links_own_select" on public.profile_links
  for select to authenticated
  using (auth.uid() = user_id);

-- Clients may toggle visibility only. Code minting/rotation is RPC-only so
-- nobody can pick a guessable code for themselves.
create policy "profile_links_own_update" on public.profile_links
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on table public.profile_links from anon, authenticated;
grant select on table public.profile_links to authenticated;
grant update (enabled) on table public.profile_links to authenticated;

-- 16 chars of base62 from 18 random bytes (>= 95 bits of entropy).
create or replace function public.generate_profile_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  candidate text;
begin
  loop
    candidate := left(
      regexp_replace(encode(extensions.gen_random_bytes(18), 'base64'), '[^A-Za-z0-9]', '', 'g'),
      16
    );
    if length(candidate) = 16
       and not exists (select 1 from public.profile_links where code = candidate) then
      return candidate;
    end if;
  end loop;
end;
$$;

revoke all on function public.generate_profile_code() from public;

create or replace function public.get_or_create_profile_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result text;
begin
  if caller is null then
    raise exception 'unauthenticated';
  end if;
  select code into result from public.profile_links where user_id = caller;
  if result is null then
    insert into public.profile_links (user_id, code)
      values (caller, public.generate_profile_code())
      returning code into result;
  end if;
  return result;
end;
$$;

create or replace function public.rotate_profile_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result text;
begin
  if caller is null then
    raise exception 'unauthenticated';
  end if;
  insert into public.profile_links (user_id, code)
    values (caller, public.generate_profile_code())
    on conflict (user_id) do update
      set code = excluded.code, rotated_at = now()
    returning code into result;
  return result;
end;
$$;

-- Public resolver for the /p/<code> page. Anon-callable on purpose: the
-- page has to render before install/sign-in. Returns only what the profile
-- sheet shows anyway, and only for enabled links.
create or replace function public.profile_by_code(code_in text)
returns json
language sql
security definer
set search_path = ''
stable
as $$
  select json_build_object('id', u.id, 'name', u.name, 'profile_photo_url', u.profile_photo_url)
  from public.profile_links pl
  join public.users u on u.id = pl.user_id
  where pl.code = code_in and pl.enabled;
$$;

revoke all on function public.get_or_create_profile_code() from public;
revoke all on function public.rotate_profile_code() from public;
revoke all on function public.profile_by_code(text) from public;
grant execute on function public.get_or_create_profile_code() to authenticated;
grant execute on function public.rotate_profile_code() to authenticated;
grant execute on function public.profile_by_code(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 3. contact_sync_log
-- ------------------------------------------------------------
create table if not exists public.contact_sync_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  synced_at timestamptz not null default now(),
  match_count integer not null default 0
);

create index if not exists idx_contact_sync_log_user_time
  on public.contact_sync_log (user_id, synced_at desc);

alter table public.contact_sync_log enable row level security;

create policy "contact_sync_log_own_select" on public.contact_sync_log
  for select to authenticated
  using (auth.uid() = user_id);

-- Written only by match-contacts under the service role.
revoke all on table public.contact_sync_log from anon, authenticated;
grant select on table public.contact_sync_log to authenticated;
