// Queue helpers for the async ingest pipeline. The queue table is
// public.event_ingest_queue (see migration for shape). Callers:
//   - sync-curated-events (fetch stage) calls enqueueMany + fetchExistingKeys
//   - process-curated-events (LLM stage) calls claimBatch + one of
//     {completeCandidate, deferForRateLimit, markPermanentFail}
//
// Single-worker design for now: claimBatch does a plain UPDATE ... SET
// status='processing' with no row-level lock. Upgrade to FOR UPDATE SKIP
// LOCKED via a SECURITY DEFINER function if we ever run more than one
// processor invocation at a time.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import type { EventSource } from '../_shared/types.ts'
import type { Candidate } from './types.ts'

// ---------- retry policy ---------- //

// Backoff schedule keyed by retry_count that's ABOUT to be incremented.
// e.g. current retry_count=0 → wait 1 min → retry_count becomes 1.
// After MAX_RETRIES defers the row moves to 'failed_permanent'.
const BACKOFF_MINUTES = [1, 5, 15, 30, 60]
const MAX_RETRIES = BACKOFF_MINUTES.length

function nextRetryAt(retryCount: number): Date {
  const minutes = BACKOFF_MINUTES[Math.min(retryCount, BACKOFF_MINUTES.length - 1)]
  return new Date(Date.now() + minutes * 60_000)
}

// ---------- queue row shape ---------- //

export type QueueRow = {
  id: string
  source: EventSource
  external_id: string
  kind: 'classify' | 'extract'
  candidate: Candidate
  status: 'pending' | 'processing' | 'failed_permanent'
  retry_count: number
  next_retry_at: string
  last_error: string | null
  created_at: string
  updated_at: string
}

// ---------- fetch-stage helpers ---------- //

// Look up which (source, external_id) pairs already exist in the queue OR
// in public.events for the given source, so adapters can skip re-fetching
// events they've already processed or are about to process. Returns a Set
// of external_ids for that source.
export async function fetchSeenExternalIds(
  supabase: SupabaseClient,
  source: EventSource,
  windowStart: Date,
): Promise<Set<string>> {
  const [inEvents, inQueue] = await Promise.all([
    supabase
      .from('events')
      .select('external_id')
      .eq('source', source)
      .gte('date', windowStart.toISOString()),
    supabase
      .from('event_ingest_queue')
      .select('external_id')
      .eq('source', source),
  ])
  const set = new Set<string>()
  for (const r of inEvents.data ?? []) if (r.external_id) set.add(r.external_id)
  for (const r of inQueue.data ?? []) if (r.external_id) set.add(r.external_id)
  return set
}

export type EnqueueResult = { enqueued: number; deduped: number }

// Batched upsert. Ignores conflicts on (source, external_id) so re-fetching
// a still-pending event is a no-op instead of resetting its retry_count.
export async function enqueueMany(
  supabase: SupabaseClient,
  candidates: Candidate[],
): Promise<EnqueueResult> {
  if (candidates.length === 0) return { enqueued: 0, deduped: 0 }

  const rows = candidates.map((c) => ({
    source: c.source,
    external_id: c.external_id,
    kind: c.kind,
    candidate: c,
    status: 'pending' as const,
    retry_count: 0,
    next_retry_at: new Date().toISOString(),
  }))

  // ignoreDuplicates keeps the existing row untouched — we never want a
  // re-fetch to blow away retry state or bump processing rows back to
  // pending.
  const { data, error } = await supabase
    .from('event_ingest_queue')
    .upsert(rows, { onConflict: 'source,external_id', ignoreDuplicates: true })
    .select('id')

  if (error) throw new Error(`enqueueMany failed: ${error.message}`)
  const enqueued = data?.length ?? 0
  return { enqueued, deduped: candidates.length - enqueued }
}

// ---------- process-stage helpers ---------- //

// Grab up to `limit` pending rows whose retry window has elapsed. Marks
// them 'processing' so a concurrent invocation wouldn't re-claim (even
// though we don't run concurrent processors today).
export async function claimBatch(
  supabase: SupabaseClient,
  limit: number,
): Promise<QueueRow[]> {
  // Two-step: select ids in the update-eligible set, then UPDATE ... RETURNING
  // to mark them processing and hand them back atomically-ish. Postgres's
  // isolation prevents a second concurrent claim from double-picking most
  // of the time; this is good enough for single-worker cron.
  const { data: candidates, error: selErr } = await supabase
    .from('event_ingest_queue')
    .select('id')
    .eq('status', 'pending')
    .lte('next_retry_at', new Date().toISOString())
    .order('next_retry_at', { ascending: true })
    .limit(limit)
  if (selErr) throw new Error(`claimBatch select failed: ${selErr.message}`)
  const ids = (candidates ?? []).map((r) => r.id)
  if (ids.length === 0) return []

  const { data, error } = await supabase
    .from('event_ingest_queue')
    .update({ status: 'processing' })
    .in('id', ids)
    .eq('status', 'pending')     // safety: don't clobber a status change we missed
    .select('*')
  if (error) throw new Error(`claimBatch update failed: ${error.message}`)
  return (data ?? []) as QueueRow[]
}

// Successful processing: row's work is done, delete from queue. The event
// itself lives in public.events now.
export async function completeCandidate(
  supabase: SupabaseClient,
  id: string,
): Promise<void> {
  const { error } = await supabase
    .from('event_ingest_queue')
    .delete()
    .eq('id', id)
  if (error) throw new Error(`completeCandidate failed: ${error.message}`)
}

// Rate limit hit: leave the row for a later cron with a backoff delay and
// note. Returns whether we're giving up (permanent fail) or trying again.
export async function deferForRateLimit(
  supabase: SupabaseClient,
  row: QueueRow,
  error: string,
): Promise<'retry' | 'permanent'> {
  const nextCount = row.retry_count + 1
  if (nextCount > MAX_RETRIES) {
    await markPermanentFail(supabase, row.id, `rate limited ${nextCount} times: ${error}`)
    return 'permanent'
  }
  const { error: err } = await supabase
    .from('event_ingest_queue')
    .update({
      status: 'pending',
      retry_count: nextCount,
      next_retry_at: nextRetryAt(nextCount - 1).toISOString(),
      last_error: error.slice(0, 500),
    })
    .eq('id', row.id)
  if (err) throw new Error(`deferForRateLimit failed: ${err.message}`)
  return 'retry'
}

// Non-retryable failure (bad data, adapter bug, permanent LLM refusal).
// Leave the row in place with status='failed_permanent' for ops review;
// don't clog the pending queue with it.
export async function markPermanentFail(
  supabase: SupabaseClient,
  id: string,
  error: string,
): Promise<void> {
  const { error: err } = await supabase
    .from('event_ingest_queue')
    .update({
      status: 'failed_permanent',
      last_error: error.slice(0, 500),
    })
    .eq('id', id)
  if (err) throw new Error(`markPermanentFail failed: ${err.message}`)
}
