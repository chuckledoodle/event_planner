-- ============================================================
-- Require SMS verification for contact-matchable phone numbers
-- ============================================================
-- Supersedes the v1 "collect unverified" position in
-- docs/specs/add-friends-from-contacts.md.
--
-- Verification runs through Supabase Auth's phone-change flow
-- (auth.updateUser({ phone }) -> auth.verifyOtp({ type: 'phone_change' })),
-- so GoTrue owns code generation, expiry, resend throttling and attempt
-- limits, and the confirmed number lands in auth.users -- which PostgREST
-- does not expose at all.
--
-- public.user_phones therefore stops being client-writable and becomes a
-- pure mirror of "phones GoTrue has confirmed", maintained by trigger. It
-- exists only so match-contacts has an RLS-safe, indexed hash to query.
--
-- WHY unique(phone_sha256) IS NOW SAFE: the earlier migration deliberately
-- left this off, because with unverified numbers a squatter could claim
-- someone else's number and permanently lock the real owner out. Ownership
-- is now proven by SMS before a row can exist, so first-claim-wins is
-- correct rather than dangerous. auth.users.phone is itself unique, so
-- this mostly mirrors a guarantee GoTrue already enforces.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Drop unverified rows.
-- ------------------------------------------------------------
-- Every row predating this migration was collected without proof of
-- ownership, so none of them can be grandfathered in. On dev this is 4
-- test fixtures; prod has never had this table. Anyone affected re-adds
-- their number through the verified flow.
delete from public.user_phones;

-- ------------------------------------------------------------
-- 2. Schema
-- ------------------------------------------------------------
alter table public.user_phones
  add column if not exists phone_verified_at timestamptz not null default now();

-- The default exists only so the ALTER can run against a non-empty table;
-- the trigger always supplies the real value.
alter table public.user_phones alter column phone_verified_at drop default;

alter table public.user_phones
  drop constraint if exists user_phones_sha256_unique;
alter table public.user_phones
  add constraint user_phones_sha256_unique unique (phone_sha256);

-- ------------------------------------------------------------
-- 3. Mirror confirmed phones from auth.users
-- ------------------------------------------------------------
-- GoTrue stores phone as bare digits ('12125550123'), not E.164. The hash
-- has to be taken over the same '+'-prefixed string the client normalizes
-- to, or nothing will ever match. Handle both shapes so this stays correct
-- if GoTrue's normalization changes.
create or replace function public.sync_verified_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  e164 text;
begin
  -- Unconfirmed or removed number: drop any mirrored row.
  if new.phone is null or new.phone = '' or new.phone_confirmed_at is null then
    delete from public.user_phones where user_id = new.id;
    return new;
  end if;

  e164 := case
    when left(new.phone, 1) = '+' then new.phone
    else '+' || new.phone
  end;

  -- Ignore anything that isn't a plausible E.164 number rather than
  -- tripping the CHECK constraint and failing the auth write.
  if e164 !~ '^\+[1-9]\d{1,14}$' then
    return new;
  end if;

  insert into public.user_phones (user_id, phone_e164, phone_verified_at)
  values (new.id, e164, new.phone_confirmed_at)
  on conflict (user_id) do update
    set phone_e164 = excluded.phone_e164,
        phone_verified_at = excluded.phone_verified_at;

  return new;
end
$$;

drop trigger if exists sync_verified_phone_trg on auth.users;
create trigger sync_verified_phone_trg
after insert or update of phone, phone_confirmed_at on auth.users
for each row
execute function public.sync_verified_phone();

-- ------------------------------------------------------------
-- 4. Clients may read their own row, and nothing else
-- ------------------------------------------------------------
-- Writes now come exclusively from the trigger (security definer, so it
-- bypasses these policies). Dropping the write policies is what actually
-- enforces "verified only" -- without it a client could still insert an
-- arbitrary number straight into the match table.
drop policy if exists "user_phones_own_insert" on public.user_phones;
drop policy if exists "user_phones_own_update" on public.user_phones;
drop policy if exists "user_phones_own_delete" on public.user_phones;

-- Removing your number is done via auth.updateUser({ phone: '' }), which
-- fires the trigger above and deletes the mirrored row.

-- "user_phones_own_select" from the previous migration is kept as-is.
