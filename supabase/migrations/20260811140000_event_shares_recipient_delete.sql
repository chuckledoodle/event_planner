-- Let the recipient dismiss shares from their own inbox. Additive to
-- the existing sender_delete policy — either side can now delete their
-- side of the share.
create policy "event_shares_recipient_delete" on public.event_shares
  for delete to authenticated
  using (auth.uid() = recipient_id);
