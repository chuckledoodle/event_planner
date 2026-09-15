-- ============================================================
-- fan_out_curated_sync(sources): one pg_net request per source
-- ============================================================
-- 20260914180000 had sync-curated-events fan out by fetching itself once
-- per source and awaiting all 16. Self-invocations share the function's
-- worker, so the parent died with WORKER_RESOURCE_LIMIT and only 7 of 16
-- children delivered candidates (prod, 2026-09-14). pg_net requests are
-- the proven path (20260819130000): queued by Postgres, delivered as
-- independent invocations, nothing held open. The function now passes its
-- source list to this RPC and returns at once; the list still lives only
-- in sources.ts.
-- ============================================================

create or replace function public.fan_out_curated_sync(sources text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s text;
  n integer := 0;
  base_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url');
  anon text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
begin
  foreach s in array sources loop
    if s !~ '^[a-z0-9_]+$' then
      raise exception 'fan_out_curated_sync: bad source name %', s;
    end if;
    perform net.http_post(
      url := base_url || '/functions/v1/sync-curated-events?source=' || s,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || anon
      ),
      timeout_milliseconds := 300000
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Edge Functions call this with the service role; nobody else needs it.
revoke all on function public.fan_out_curated_sync(text[]) from public, anon, authenticated;
grant execute on function public.fan_out_curated_sync(text[]) to service_role;
