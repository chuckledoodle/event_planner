// Curated-events orchestration.
//
// Per source:
//   1. Load already-synced external_ids in the window (pre-LLM dedupe)
//   2. Adapter returns NormalizedEvent[] (post-deterministic drops)
//   3. LLM relevance + category judgment; drop if not relevant
//   4. Resolve coordinates + neighborhood via Mapbox (forward or reverse
//      depending on what the adapter supplied); drop if we can't produce both
//   5. Batched upsert on (source, external_id)
//
// Sources run serially so a slow adapter can't crowd a fast one out of the
// Edge Function's execution budget, and so logs/stats are easier to attribute.
// LLM classification within a source runs with limited concurrency to fit in
// the wall-clock budget.

import { createAdminClient } from '../_shared/supabase.ts'
import { forwardGeocode, reverseGeocode } from '../_shared/neighborhoods.ts'
import type { EventCategory } from '../_shared/event-categories.ts'
import type { EventInsert, EventSource } from '../_shared/types.ts'
import type { NormalizedEvent, SourceStats } from './types.ts'
import { classifyEvent as classifyRelevance } from './classify.ts'
import { SOURCES } from './sources.ts'
import { mapWithConcurrency } from './concurrency.ts'
import { LLM_CONCURRENCY } from './concurrency-config.ts'

const WINDOW_DAYS = 60
const UPSERT_BATCH = 50
const TEST_PAGE_SIZE = 5

export type RunOptions = {
  sources: EventSource[]
  test?: boolean            // limits adapters to first page + tighter safety caps
}

export type RunResult = Record<string, SourceStats>

export async function runSources(opts: RunOptions): Promise<RunResult> {
  const supabase = createAdminClient()
  const windowStart = new Date()
  const windowEnd = new Date(windowStart)
  windowEnd.setDate(windowEnd.getDate() + WINDOW_DAYS)

  const result: RunResult = {}
  for (const source of opts.sources) {
    const entry = SOURCES[source]
    if (!entry) {
      result[source] = emptyStats([`no adapter registered for source '${source}'`])
      continue
    }
    try {
      const seen = await loadSeenExternalIds(supabase, source, windowStart)
      const stats = emptyStats()
      const fetched = await entry.adapter({
        windowStart,
        windowEnd,
        seenExternalIds: seen,
        maxPages: opts.test ? 1 : undefined,
        pageSize: opts.test ? TEST_PAGE_SIZE : undefined,
        errorSink: stats.errors,
      })
      const finalStats = await processFetched(supabase, fetched, stats)
      result[source] = finalStats
    } catch (err) {
      result[source] = emptyStats([`adapter '${source}' failed: ${errMessage(err)}`])
    }
  }
  return result
}

// ---------- per-source processing ---------- //

async function processFetched(
  supabase: ReturnType<typeof createAdminClient>,
  fetched: NormalizedEvent[],
  stats: SourceStats,
): Promise<SourceStats> {
  stats.fetched = fetched.length

  // Structured-source events need a classify pass; HTML-scrape events
  // (pre_classified) already did that inside the adapter.
  const needsClassify = fetched
    .map((ev, i) => ({ ev, i }))
    .filter(({ ev }) => !ev.pre_classified)

  const classifyResults = await mapWithConcurrency(
    needsClassify,
    LLM_CONCURRENCY,
    ({ ev }) =>
      classifyRelevance({
        title: ev.title,
        description: ev.description,
        eventType: ev.event_type,
        audience: ev.audience,
        venueName: ev.venue_name,
        source: ev.source_display_name,
      }),
    stats.errors,
  )

  const verdictByIndex = new Map<number, ReturnType<typeof toVerdict> | null>()
  needsClassify.forEach(({ i }, resultIdx) => {
    verdictByIndex.set(i, classifyResults[resultIdx] ? toVerdict(classifyResults[resultIdx]!) : null)
  })

  const inserts: EventInsert[] = []
  // Per-batch reverse-geocode cache — a library / single venue used by N
  // events costs one Mapbox call, not N.
  const geoCache = new Map<string, { neighborhood: string | null; borough: string | null }>()
  for (let i = 0; i < fetched.length; i++) {
    const ev = fetched[i]

    let category: EventCategory
    let description: string | null
    if (ev.pre_classified) {
      category = ev.pre_classified.category
      description = ev.pre_classified.description
    } else {
      const verdict = verdictByIndex.get(i)
      if (verdict === undefined || verdict === null) {
        stats.llm_failed++
        continue
      }
      if (!verdict.relevant) {
        stats.llm_dropped++
        continue
      }
      category = verdict.category
      description = verdict.description ?? ev.description
    }

    const pinned = await ensureCoordinates(ev, geoCache)
    if (!pinned) {
      stats.geocode_dropped++
      continue
    }

    inserts.push({
      title: ev.title,
      description,
      date: ev.date,
      venue_name: pinned.venue_name,
      borough: pinned.borough,
      cover_image_url: null,     // curated-partner image rights unclear — always null
      external_url: ev.external_url,
      external_id: ev.external_id,
      source: ev.source,
      latitude: pinned.latitude,
      longitude: pinned.longitude,
      neighborhood: pinned.neighborhood,
      street_address: pinned.street_address,
      admission_type: ev.admission_type,
      visibility: 'public',
      category,
    })
  }

  stats.upserted = await batchedUpsert(supabase, inserts, stats.errors)
  return stats
}

// Small shape adapter — keeps the caller unaware of classify's return shape.
function toVerdict(r: NonNullable<Awaited<ReturnType<typeof classifyRelevance>>>): {
  relevant: boolean
  category: EventCategory
  description: string | null
} {
  return { relevant: r.relevant, category: r.suggestedCategory, description: r.polishedDescription }
}

// Every curated-source event must land on the map AND have a neighborhood
// label — that's the Discover-eligibility gate. Enforced at ingest so we
// don't sink downstream storage on rows the app will never surface.
//
// Resolution order:
//   1. Adapter returned lat/lng + neighborhood → use as-is
//   2. Adapter returned lat/lng but missing neighborhood/borough →
//      reverse-geocode via Mapbox to fill the labels
//   3. Adapter returned no coords → forward-geocode the address/venue
// Any path that produces a null neighborhood → drop the event.
async function ensureCoordinates(
  ev: NormalizedEvent,
  cache: Map<string, { neighborhood: string | null; borough: string | null }>,
): Promise<{
  venue_name: string
  street_address: string | null
  borough: string | null
  latitude: number
  longitude: number
  neighborhood: string
} | null> {
  if (ev.latitude !== null && ev.longitude !== null) {
    let neighborhood = ev.neighborhood
    let borough = ev.borough
    if (!neighborhood || !borough) {
      const key = `${ev.latitude.toFixed(5)},${ev.longitude.toFixed(5)}`
      let labels = cache.get(key)
      if (!labels) {
        const fetched = await reverseGeocode(ev.latitude, ev.longitude)
        if (!fetched) return null
        labels = fetched
        cache.set(key, labels)
      }
      neighborhood = neighborhood ?? labels.neighborhood
      borough = borough ?? labels.borough
    }
    if (!neighborhood) return null
    return {
      venue_name: ev.venue_name,
      street_address: ev.street_address,
      borough,
      latitude: ev.latitude,
      longitude: ev.longitude,
      neighborhood,
    }
  }

  const addressForGeocode = ev.street_address ?? ev.venue_name
  const geo = await forwardGeocode(addressForGeocode, ev.borough ?? undefined)
  if (!geo || !geo.neighborhood) return null

  return {
    venue_name: ev.venue_name,
    street_address: ev.street_address,
    borough: ev.borough ?? geo.borough,
    latitude: geo.lat,
    longitude: geo.lng,
    neighborhood: geo.neighborhood,
  }
}

async function batchedUpsert(
  supabase: ReturnType<typeof createAdminClient>,
  rows: EventInsert[],
  errors: string[],
): Promise<number> {
  let total = 0
  for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
    const batch = rows.slice(i, i + UPSERT_BATCH)
    const { data, error } = await supabase
      .from('events')
      .upsert(batch, { onConflict: 'source,external_id' })
      .select('id')
    if (error) {
      errors.push(`upsert batch ${i / UPSERT_BATCH}: ${error.message}`)
      continue
    }
    total += data?.length ?? 0
  }
  return total
}

async function loadSeenExternalIds(
  supabase: ReturnType<typeof createAdminClient>,
  source: EventSource,
  windowStart: Date,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('events')
    .select('external_id')
    .eq('source', source)
    .gte('date', windowStart.toISOString())
  if (error || !data) return new Set()
  const set = new Set<string>()
  for (const row of data) {
    if (row.external_id) set.add(row.external_id)
  }
  return set
}

function emptyStats(errors: string[] = []): SourceStats {
  return {
    fetched: 0,
    already_synced: 0,
    llm_dropped: 0,
    llm_failed: 0,
    geocode_dropped: 0,
    upserted: 0,
    errors,
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
