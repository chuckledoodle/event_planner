-- Add accepted_at column to friendships (used by types/database.ts but missing in live DB)
alter table public.friendships
  add column accepted_at timestamptz;

-- Enforce one invite link per user
alter table public.invite_links
  add constraint invite_links_user_id_key unique (user_id);

-- Drop redundant/incorrect uniqueness on events.external_id
-- - events_external_id_unique blocked different sources from sharing an external_id (incorrect)
-- - events_source_external_id_key is redundant with the partial unique index events_source_external_id_idx
alter table public.events
  drop constraint if exists events_external_id_unique;

alter table public.events
  drop constraint if exists events_source_external_id_key;

-- Allow optional description on user-created events
alter table public.events
  alter column description drop not null;

-- Let users delete series they created
create policy "Users can delete their own series"
  on public.series for delete
  using (auth.uid() = created_by);

-- Drop fof_allowlist: per-friend bridge permissions replaced by global users.is_bridge
drop table if exists public.fof_allowlist;
