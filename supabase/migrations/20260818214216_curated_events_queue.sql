-- ============================================================
-- Async ingest queue for the curated-partners pipeline
-- ============================================================
-- Path C from 2026-08-18 refactor discussion. Decouples the source-fetch
-- stage (fast, bounded by HTTP latency) from the LLM stage (slow, bounded
-- by Vercel AI Gateway free-tier RPM caps) so a single Edge Function
-- invocation no longer has to do both inside its 150s wall-clock budget.
--
-- Flow:
--   1. sync-curated-events (cron: daily) fetches sources → writes candidates
--   2. process-curated-events (cron: every 5 min) claims N rows → runs LLM
--      → upserts to public.events → deletes the queue row
-- Rate-limited attempts leave the row in place with an incremented
-- retry_count and a later next_retry_at, so the queue drains at whatever
-- pace the LLM quota allows.
-- ============================================================

create table public.event_ingest_queue (
  id             uuid primary key default gen_random_uuid(),
  source         public.event_source not null,
  external_id    text not null,
  -- 'classify' for structured sources (adapter pre-normalized the event;
  -- LLM only judges relevance + polishes description + suggests category).
  -- 'extract' for HTML-scrape sources (adapter fetched page text; LLM
  -- does both extraction and relevance in one call).
  kind           text not null check (kind in ('classify', 'extract')),
  -- Full input needed by the processor: partial NormalizedEvent for
  -- 'classify', or { page_url, page_text, partial fields } for 'extract'.
  candidate      jsonb not null,
  status         text not null default 'pending'
    check (status in ('pending', 'processing', 'failed_permanent')),
  retry_count    int not null default 0,
  next_retry_at  timestamptz not null default now(),
  last_error     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Dedupe: an adapter shouldn't enqueue the same source event twice.
  -- Same key as events.(source,external_id) so failed rows don't
  -- prevent legitimate re-fetches once cleared.
  unique (source, external_id)
);

-- Processor's hot path: find pending rows whose retry window has elapsed.
create index event_ingest_queue_ready_idx
  on public.event_ingest_queue (next_retry_at)
  where status = 'pending';

-- Ops visibility: quickly grep the failed-permanent bucket.
create index event_ingest_queue_failed_idx
  on public.event_ingest_queue (source)
  where status = 'failed_permanent';

-- Trigger to keep updated_at fresh on every write.
create or replace function public.event_ingest_queue_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

create trigger event_ingest_queue_touch_updated_at_trg
before update on public.event_ingest_queue
for each row
execute function public.event_ingest_queue_touch_updated_at();

-- Only the service role writes/reads this table (Edge Functions). No RLS
-- policies for anon/authenticated — enable RLS with deny-by-default.
alter table public.event_ingest_queue enable row level security;
