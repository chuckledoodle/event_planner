// Fetch-stage orchestration for the curated-events pipeline.
//
// Per source:
//   1. Load already-seen external_ids (union of events + queue rows) so
//      adapters don't re-fetch what we've already processed or queued.
//   2. Call adapter → Candidate[] (ClassifyCandidate for structured
//      sources, ExtractCandidate for HTML-scrape sources).
//   3. Enqueue candidates into event_ingest_queue. Dupes on
//      (source, external_id) are silently ignored so re-runs are cheap.
//
// LLM work happens in the processor (process-curated-events), not here.
// This stage's only budget is HTTP time to fetch sources — comfortably
// under the 150s Edge Function wall-clock cap.

import { createAdminClient } from '../_shared/supabase.ts'
import type { EventSource } from '../_shared/types.ts'
import type { FetchStats } from './types.ts'
import { SOURCES } from './sources.ts'
import { enqueueMany, fetchSeenExternalIds } from './queue.ts'

const WINDOW_DAYS = 60
const TEST_PAGE_SIZE = 5

export type RunFetchOptions = {
  sources: EventSource[]
  test?: boolean            // limits adapters to first page + tighter page size
  refresh?: boolean         // ignore already-seen ids so existing rows re-ingest
                            // (processor upserts DO UPDATE → category corrected
                            // in place, row id + RSVPs preserved)
}

export type RunFetchResult = Record<string, FetchStats>

export async function runFetch(opts: RunFetchOptions): Promise<RunFetchResult> {
  const supabase = createAdminClient()
  const windowStart = new Date()
  const windowEnd = new Date(windowStart)
  windowEnd.setDate(windowEnd.getDate() + WINDOW_DAYS)

  const result: RunFetchResult = {}
  for (const source of opts.sources) {
    const entry = SOURCES[source]
    if (!entry) {
      result[source] = emptyStats([`no adapter registered for source '${source}'`])
      continue
    }
    const stats = emptyStats()
    try {
      const seen = opts.refresh
        ? new Set<string>()
        : await fetchSeenExternalIds(supabase, source, windowStart)
      const candidates = await entry.adapter({
        windowStart,
        windowEnd,
        seenExternalIds: seen,
        maxPages: opts.test ? 1 : undefined,
        pageSize: opts.test ? TEST_PAGE_SIZE : undefined,
        errorSink: stats.errors,
      })
      stats.candidates_fetched = candidates.length
      const { enqueued, deduped } = await enqueueMany(supabase, candidates)
      stats.candidates_enqueued = enqueued
      stats.candidates_deduped = deduped
    } catch (err) {
      stats.errors.push(`adapter '${source}' failed: ${errMessage(err)}`)
    }
    result[source] = stats
  }
  return result
}

function emptyStats(errors: string[] = []): FetchStats {
  return {
    candidates_fetched: 0,
    candidates_enqueued: 0,
    candidates_deduped: 0,
    errors,
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
