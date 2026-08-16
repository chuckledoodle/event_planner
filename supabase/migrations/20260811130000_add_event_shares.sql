-- ============================================================
-- Add event_shares — records when a user shares an event with a friend
-- ============================================================
-- The share sheet's friend-picker used to show "Sent ✓" but never persisted
-- anything. This table stores the intent so:
--   - Sender sees confirmation their share landed (real vs stub)
--   - Recipient can eventually see "shared with you" badges / push notifs
--     once push infrastructure lands (follow-up work)
--   - No dedupe pain: same (sender, recipient, event) is a no-op on insert
-- ============================================================

create table if not exists public.event_shares (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.users(id) on delete cascade,
  recipient_id uuid not null references public.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(sender_id, recipient_id, event_id),
  check (sender_id != recipient_id)
);

create index if not exists idx_event_shares_recipient on public.event_shares(recipient_id);
create index if not exists idx_event_shares_sender on public.event_shares(sender_id);
create index if not exists idx_event_shares_event on public.event_shares(event_id);

alter table public.event_shares enable row level security;

-- Sender can create shares only for themselves. The recipient must be
-- someone the sender is actually friends with (enforced client-side; a
-- future migration could tighten this with a subquery check).
create policy "event_shares_sender_insert" on public.event_shares
  for insert to authenticated
  with check (auth.uid() = sender_id);

-- Sender can see their own outbox; recipient can see their own inbox.
create policy "event_shares_own_select" on public.event_shares
  for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

-- Sender can delete their share (e.g. undo). Recipient cannot delete
-- another user's share; if they don't want to see it, that's a hide
-- (not yet built).
create policy "event_shares_sender_delete" on public.event_shares
  for delete to authenticated
  using (auth.uid() = sender_id);
