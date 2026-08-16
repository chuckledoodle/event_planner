-- Enable Supabase Realtime on friendships so the Profile tab badge (pending
-- request count) updates instantly when someone sends me a request. RLS
-- restricts what the client can observe: they only receive events for rows
-- they can already select (self + friends).
alter publication supabase_realtime add table public.friendships;
