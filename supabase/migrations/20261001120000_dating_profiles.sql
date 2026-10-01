-- ============================================================
-- dating_profiles: opt-in state + filters for Discover Date mode
-- ============================================================
-- Discover Date (2026-10-01) is opt-in and hidden by default: a toggle in
-- Settings creates this row; toggling off pauses (enabled=false, row
-- kept so re-enabling is instant); "Remove dating profile" deletes it.
-- While the mode is gated (no pool yet) a row is effectively a waitlist
-- entry. Ranking, pool rules and the gate itself land later and read
-- this table under the service role.
--
-- WHY A SEPARATE TABLE: public.users is readable by every signed-in user
-- (blanket SELECT policy + table-level GRANT ALL; RLS filters rows, not
-- columns). Gender, birth year and dating preferences stay here behind
-- owner-only policies, same shape as user_phones.
--
-- Birth year, not date of birth: age-range matching only needs the year,
-- and the full date is PII we'd rather not hold.
-- ============================================================

create table if not exists public.dating_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  -- false = paused: hidden tab, out of the pool, filters kept.
  enabled boolean not null default true,
  birth_year smallint not null,
  gender text not null,
  -- Genders the user wants to see. Non-empty subset of the gender values.
  seeking text[] not null,
  age_min smallint not null default 18,
  age_max smallint not null default 99,
  -- Friends of friends are in the pool by default; contacts never are
  -- (excluded server-side via the mutual-contact edges when ranking ships).
  include_fof boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dating_profiles_gender_values
    check (gender in ('woman', 'man', 'non_binary')),
  constraint dating_profiles_seeking_values
    check (cardinality(seeking) > 0
           and seeking <@ array['woman', 'man', 'non_binary']::text[]),
  -- 18+ by year. Approximate on purpose (year granularity); the client
  -- enforces the same rule on the picker.
  constraint dating_profiles_adult
    check (birth_year between 1900 and extract(year from now())::int - 18),
  constraint dating_profiles_age_range
    check (age_min >= 18 and age_max <= 99 and age_min <= age_max)
);

-- The pool query (later) is `where enabled`.
create index if not exists idx_dating_profiles_enabled
  on public.dating_profiles(enabled) where enabled;

create or replace function public.dating_profiles_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

drop trigger if exists dating_profiles_touch_updated_at_trg on public.dating_profiles;
create trigger dating_profiles_touch_updated_at_trg
before update on public.dating_profiles
for each row
execute function public.dating_profiles_touch_updated_at();

-- ----------------------------------------------------------------------
-- RLS: owner-only for every operation. Nothing else reads this table from
-- the client; matching runs under the service role.
-- ----------------------------------------------------------------------
alter table public.dating_profiles enable row level security;

create policy "dating_profiles_own_select" on public.dating_profiles
  for select to authenticated
  using (auth.uid() = user_id);

create policy "dating_profiles_own_insert" on public.dating_profiles
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "dating_profiles_own_update" on public.dating_profiles
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "dating_profiles_own_delete" on public.dating_profiles
  for delete to authenticated
  using (auth.uid() = user_id);

-- No explicit GRANTs: ALTER DEFAULT PRIVILEGES already grants ALL on new
-- public tables to anon/authenticated/service_role (remote_schema.sql);
-- anon has no policy here, so RLS denies it outright.
