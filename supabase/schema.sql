-- ============================================================
-- event_planner — initial schema
-- Paste this entire file into the Supabase SQL editor and run.
-- ============================================================

-- Enums
create type interest_status as enum ('going', 'interested');
create type friendship_status as enum ('pending', 'accepted');
create type event_source as enum ('nyc_gov', 'ticketmaster', 'user_created');

-- ============================================================
-- Tables
-- ============================================================

-- Mirrors auth.users; auto-populated via trigger below
create table public.users (
  id               uuid references auth.users(id) on delete cascade primary key,
  email            text unique not null,
  name             text not null,
  bio              text,
  profile_photo_url text,
  is_bridge        boolean default true not null,
  created_at       timestamptz default now() not null
);

create table public.events (
  id               uuid default gen_random_uuid() primary key,
  title            text not null,
  description      text not null,
  date             timestamptz not null,
  venue_name       text,
  borough          text,
  cover_image_url  text,
  external_url     text,
  source           event_source not null,
  external_id      text,
  created_by       uuid references public.users(id) on delete set null,
  created_at       timestamptz default now() not null,
  latitude         float,
  longitude        float,
  neighborhood     text,
  street_address   text
);

create table public.event_interests (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references public.users(id) on delete cascade not null,
  event_id   uuid references public.events(id) on delete cascade not null,
  status     interest_status not null,
  created_at timestamptz default now() not null,
  unique (user_id, event_id)
);

create table public.friendships (
  id           uuid default gen_random_uuid() primary key,
  requester_id uuid references public.users(id) on delete cascade not null,
  addressee_id uuid references public.users(id) on delete cascade not null,
  status       friendship_status not null default 'pending',
  created_at   timestamptz default now() not null,
  accepted_at  timestamptz
);

create table public.invite_links (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references public.users(id) on delete cascade not null unique,
  token      uuid default gen_random_uuid() not null unique,
  created_at timestamptz default now() not null
);

create table public.fof_allowlist (
  id              uuid default gen_random_uuid() primary key,
  granting_user_id uuid references public.users(id) on delete cascade not null,
  visible_user_id  uuid references public.users(id) on delete cascade not null,
  created_at       timestamptz default now() not null,
  unique (granting_user_id, visible_user_id)
);

-- ============================================================
-- Indexes
-- ============================================================

create index on public.events (borough);
create index on public.events (date);
create index on public.events (source);
create index on public.events (neighborhood);
alter table public.events add constraint events_source_external_id_key unique (source, external_id);
create index on public.event_interests (user_id);
create index on public.event_interests (event_id);
create index on public.friendships (requester_id);
create index on public.friendships (addressee_id);
create index on public.invite_links (user_id);
create index on public.fof_allowlist (granting_user_id);
create index on public.fof_allowlist (visible_user_id);

-- ============================================================
-- Trigger: auto-create public.users row on sign-up
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.users (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1)
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.users enable row level security;
alter table public.events enable row level security;
alter table public.event_interests enable row level security;
alter table public.friendships enable row level security;
alter table public.invite_links enable row level security;
alter table public.fof_allowlist enable row level security;

-- users
create policy "Authenticated users can read all profiles"
  on public.users for select
  using (auth.uid() is not null);

create policy "Users can update their own profile"
  on public.users for update
  using (auth.uid() = id);

-- events
create policy "Authenticated users can read events"
  on public.events for select
  using (auth.uid() is not null);

create policy "Users can create events"
  on public.events for insert
  with check (auth.uid() = created_by);

create policy "Users can update their own events"
  on public.events for update
  using (auth.uid() = created_by);

create policy "Users can delete their own events"
  on public.events for delete
  using (auth.uid() = created_by);

-- event_interests
create policy "Authenticated users can read event interests"
  on public.event_interests for select
  using (auth.uid() is not null);

create policy "Users can manage their own event interests"
  on public.event_interests for all
  using (auth.uid() = user_id);

-- invite_links
create policy "Users can read any invite link by token"
  on public.invite_links for select
  using (auth.uid() is not null);

create policy "Users can manage their own invite link"
  on public.invite_links for all
  using (auth.uid() = user_id);

-- friendships
create policy "Users can read their own friendships"
  on public.friendships for select
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

create policy "Users can send friend requests"
  on public.friendships for insert
  with check (auth.uid() = requester_id);

create policy "Addressee can accept or decline"
  on public.friendships for update
  using (auth.uid() = addressee_id);

create policy "Users can delete their own friendships"
  on public.friendships for delete
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- fof_allowlist
create policy "Users can read relevant fof allowlist entries"
  on public.fof_allowlist for select
  using (
    auth.uid() = granting_user_id
    or auth.uid() = visible_user_id
    or exists (
      select 1 from public.friendships
      where status = 'accepted'
      and (
        (requester_id = auth.uid() and addressee_id = fof_allowlist.granting_user_id)
        or (addressee_id = auth.uid() and requester_id = fof_allowlist.granting_user_id)
      )
    )
  );

create policy "Users can manage entries they grant"
  on public.fof_allowlist for all
  using (auth.uid() = granting_user_id);

-- ============================================================
-- Series (addendum — run after initial schema)
-- ============================================================

create table public.series (
  id              uuid default gen_random_uuid() primary key,
  name            text not null,
  description     text,
  cadence         text,                -- null = ad-hoc; e.g. "Every Tuesday evening"
  venue_name      text,
  cover_image_url text,
  created_by      uuid references public.users(id) on delete set null,
  created_at      timestamptz default now() not null
);

alter table public.events
  add column series_id uuid references public.series(id) on delete set null;

create index on public.series (created_by);
create index on public.events (series_id);

alter table public.series enable row level security;

create policy "Authenticated users can read all series"
  on public.series for select
  using (auth.uid() is not null);

create policy "Users can create series"
  on public.series for insert
  with check (auth.uid() = created_by);

create policy "Users can update their own series"
  on public.series for update
  using (auth.uid() = created_by);
