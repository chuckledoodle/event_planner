-- ============================================================
-- user_phones: phone number on file, for contact matching
-- ============================================================
-- Backs "Add friends from contacts" (docs/specs/add-friends-from-contacts.md).
-- The client normalizes a phone to E.164, SHA-256 hashes its contact book
-- on-device, and asks match-contacts which hashes belong to Atlas users.
--
-- WHY A SEPARATE TABLE INSTEAD OF users.phone_e164:
--   public.users carries "Authenticated users can read all profiles"
--   (SELECT USING auth.uid() IS NOT NULL) plus a table-level GRANT ALL to
--   authenticated. RLS filters rows, not columns, so a phone column on
--   users would be readable by every signed-in user. Hiding it would mean
--   revoking the table-level SELECT and re-granting an explicit column
--   allowlist -- which then has to be amended for every future column on
--   users. A 1:1 extension table keeps the sensitive attribute behind its
--   own owner-only policies and leaves users' grants untouched.
--
-- The stored phone_sha256 is derived by trigger, never by the client, so
-- the hash can't be poisoned by a client sending a mismatched pair. Both
-- sides hash the same input: a bare E.164 string, no separator, lowercase
-- hex digest.
-- ============================================================

create table if not exists public.user_phones (
  user_id uuid primary key references public.users(id) on delete cascade,
  phone_e164 text not null,
  -- Populated by trigger from phone_e164. Never written by the client.
  -- (NOT NULL is checked after BEFORE-ROW triggers, so no default needed.)
  phone_sha256 text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- E.164: '+', a nonzero country digit, then up to 14 more digits.
  constraint user_phones_e164_format check (phone_e164 ~ '^\+[1-9]\d{1,14}$')
);

-- The match lookup is `where phone_sha256 = any($1)`.
create index if not exists idx_user_phones_sha256 on public.user_phones(phone_sha256);

-- ----------------------------------------------------------------------
-- NOT unique on purpose. v1 collects phone numbers unverified (SMS OTP is
-- an explicit v1 cut). A unique constraint would let whoever claims a
-- number first lock the real owner out of ever registering it -- a denial
-- vector that's worse than the duplicate it prevents, since a match only
-- ever produces a friend *request* the target still has to accept.
-- Add `unique (phone_sha256)` in the same migration that adds
-- verification, and dedupe survivors at that point.
-- ----------------------------------------------------------------------

-- ----------------------------------------------------------------------
-- Derive the hash server-side on every write.
-- ----------------------------------------------------------------------
create or replace function public.user_phones_set_sha256()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.phone_sha256 = encode(extensions.digest(new.phone_e164, 'sha256'), 'hex');
  new.updated_at = now();
  return new;
end
$$;

drop trigger if exists user_phones_set_sha256_trg on public.user_phones;
create trigger user_phones_set_sha256_trg
before insert or update on public.user_phones
for each row
execute function public.user_phones_set_sha256();

-- ----------------------------------------------------------------------
-- RLS: a row is visible only to the user it belongs to. Matching itself
-- runs in the match-contacts Edge Function under the service role, which
-- bypasses these policies.
-- ----------------------------------------------------------------------
alter table public.user_phones enable row level security;

create policy "user_phones_own_select" on public.user_phones
  for select to authenticated
  using (auth.uid() = user_id);

create policy "user_phones_own_insert" on public.user_phones
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "user_phones_own_update" on public.user_phones
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "user_phones_own_delete" on public.user_phones
  for delete to authenticated
  using (auth.uid() = user_id);

-- No explicit GRANTs here: the project's ALTER DEFAULT PRIVILEGES already
-- grants ALL on new public tables to anon/authenticated/service_role
-- (remote_schema.sql:720-723), and a column-level GRANT cannot subtract
-- from a table-level one. Access is therefore controlled entirely by the
-- policies above -- anon has no policy, so RLS denies it outright.
