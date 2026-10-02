-- ============================================================
-- touch_last_seen(): stamp users.last_seen_at = now() for the caller
-- ============================================================
-- users.last_seen_at exists since 20260811170000_push_infra.sql but nothing
-- wrote it (2026-10-02). The client calls this when the app opens or comes
-- back to the foreground, throttled on-device to once per few minutes.
--
-- WHY AN RPC, NOT A COLUMN GRANT: authenticated's UPDATE grant on users is
-- an explicit column list (name, bio, is_bridge, is_discoverable,
-- profile_photo_url). Granting UPDATE on last_seen_at would let a client
-- write any timestamp; this stamps server time and only for auth.uid().
-- The column stays unreadable to other users (SELECT column grant from
-- 20260911140000 unchanged).
-- ============================================================

create or replace function public.touch_last_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.users
     set last_seen_at = now()
   where id = auth.uid();
$$;

revoke all on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;
