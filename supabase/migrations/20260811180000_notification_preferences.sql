-- Per-user, per-type notification preferences. Sparse: rows only exist
-- for types the user has changed from the default (enabled=true). Absence
-- of a row means "enabled" — this avoids needing to seed rows for every
-- new user + every notification type.

create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  notification_type text not null check (
    notification_type in ('share', 'friend_request', 'rsvp')
  ),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(user_id, notification_type)
);

create index if not exists idx_notification_prefs_user
  on public.notification_preferences(user_id);

alter table public.notification_preferences enable row level security;

-- Owner-only across all operations.
create policy "notification_prefs_owner_all" on public.notification_preferences
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
