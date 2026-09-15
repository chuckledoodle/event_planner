// Shared bookkeeping for the feed syncs: one sync_runs row per invocation,
// and the post-run sweep that hides rows the feed no longer returns.
//
// The sweep is guarded. It only runs when the fetch completed cleanly AND
// covered the window it claims (all pages; and not a suspiciously small
// result vs. the last good run). Skipping is always the safe failure:
// nothing gets hidden, and the reason is recorded on the run row.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export type SyncSource = 'nyc_gov' | 'ticketmaster' | 'new_york_cares'

export type RunStats = {
  fetched: number
  upserted: number
  cancelled: number
  geocode_failed: number
  filtered: number
  // nyc_gov only
  park_resolved?: number
  repeats_skipped?: number
}

export type SyncRun = { id: number; startedAt: Date }

// A run that returns fewer than this share of the previous good run's
// fetched count is treated as a partial feed and does not sweep.
const MIN_RATIO_VS_PREVIOUS = 0.5

export async function startRun(admin: SupabaseClient, source: SyncSource): Promise<SyncRun> {
  const startedAt = new Date()
  const { data } = await admin
    .from('sync_runs')
    .insert({ source, started_at: startedAt.toISOString() })
    .select('id')
    .single()
  return { id: (data?.id as number) ?? -1, startedAt }
}

export async function finishRun(
  admin: SupabaseClient,
  run: SyncRun,
  outcome: Partial<RunStats> & { ok: boolean; hidden?: number; swept?: boolean; sweep_skipped_reason?: string | null; error?: string | null },
): Promise<void> {
  if (run.id < 0) return
  await admin
    .from('sync_runs')
    .update({ finished_at: new Date().toISOString(), ...outcome })
    .eq('id', run.id)
}

/**
 * Hide rows of `source` in [windowStart, windowEnd) not seen by this run.
 * `complete` = the fetch walked every page the API reported.
 */
export async function sweepIfSafe(
  admin: SupabaseClient,
  source: SyncSource,
  run: SyncRun,
  opts: { windowStart: Date; windowEnd: Date; fetched: number; complete: boolean },
): Promise<{ hidden: number; swept: boolean; reason: string | null }> {
  if (!opts.complete) return { hidden: 0, swept: false, reason: 'incomplete_fetch' }

  const { data: prev } = await admin
    .from('sync_runs')
    .select('fetched')
    .eq('source', source)
    .eq('ok', true)
    .eq('swept', true)
    .neq('id', run.id)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const prevFetched = (prev?.fetched as number | undefined) ?? 0
  if (prevFetched > 0 && opts.fetched < prevFetched * MIN_RATIO_VS_PREVIOUS) {
    return { hidden: 0, swept: false, reason: `fetched ${opts.fetched} < half of previous ${prevFetched}` }
  }

  const { data, error } = await admin.rpc('sweep_unseen_events', {
    src: source,
    window_start: opts.windowStart.toISOString(),
    window_end: opts.windowEnd.toISOString(),
    run_started_at: run.startedAt.toISOString(),
  })
  if (error) return { hidden: 0, swept: false, reason: `sweep error: ${error.message}` }
  return { hidden: (data as number) ?? 0, swept: true, reason: null }
}
