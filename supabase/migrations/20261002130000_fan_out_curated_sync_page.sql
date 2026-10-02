-- fan_out_curated_sync(sources, page): optional chunk index.
--
-- NYPL can't finish in one request (150s idle timeout, 2026-10-02), so the
-- runner fetches a chunk of pages per invocation and asks this RPC to queue
-- the next chunk: ...?source=nypl&page=N. Chunks run back to back as
-- separate pg_net requests (never fetched from the function itself).
-- page null = the existing fan-out (one request per source, no page param).
--
-- Replaces the 1-arg signature: keeping both would make rpc('fan_out_curated_sync',
-- {sources}) ambiguous for PostgREST.

drop function if exists public.fan_out_curated_sync(text[]);

create or replace function public.fan_out_curated_sync(sources text[], page integer default null)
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
  suffix text := case when page is null then '' else '&page=' || page::text end;
begin
  if page is not null and page < 0 then
    raise exception 'fan_out_curated_sync: bad page %', page;
  end if;
  foreach s in array sources loop
    if s !~ '^[a-z0-9_]+$' then
      raise exception 'fan_out_curated_sync: bad source name %', s;
    end if;
    perform net.http_post(
      url := base_url || '/functions/v1/sync-curated-events?source=' || s || suffix,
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

revoke all on function public.fan_out_curated_sync(text[], integer) from public, anon, authenticated;
grant execute on function public.fan_out_curated_sync(text[], integer) to service_role;
