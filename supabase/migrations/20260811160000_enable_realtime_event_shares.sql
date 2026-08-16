-- Enable Supabase Realtime on event_shares so the recipient's client can
-- react to INSERT/UPDATE/DELETE without polling. RLS still applies — clients
-- only receive rows they're allowed to read (recipient or sender).
alter publication supabase_realtime add table public.event_shares;
