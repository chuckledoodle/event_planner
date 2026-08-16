-- Add per-share read state so the recipient can distinguish "new" shares
-- from ones they've already looked at. Null = unread, timestamp = read at.
-- Dismissal (delete) is separate — a share can be read but not dismissed;
-- it stays visible in the Shared with me list until the user actively
-- dismisses it.

alter table public.event_shares
  add column if not exists read_at timestamptz;

-- Recipient can update their own share (used to set read_at). RLS is
-- row-level, so this technically permits the recipient to overwrite other
-- columns too — trust the client to only touch read_at. If we ever ship
-- a stricter guarantee, wrap in an RPC.
create policy "event_shares_recipient_update" on public.event_shares
  for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);
