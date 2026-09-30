// Processor stage: drain the ingest queue.
//
// Each invocation:
//   1. Claim up to CLAIM_LIMIT pending rows (marks them 'processing').
//   2. Run LLM classify or extract per row (parallel up to LLM_CONCURRENCY).
//   3. For each result:
//      - Relevant + geocoded → upsert to events, delete from queue.
//      - Not relevant → markPermanentFail (LLM says skip; don't retry).
//      - Rate-limited → deferForRateLimit (back to pending with backoff).
//      - Geocode-failed → markPermanentFail (can't pin on map).
//      - Other error → markPermanentFail with reason.
//
// Runs LLM_CONCURRENCY workers per invocation, sized so a full claim fits
// in ~15s of wall-clock. Even 100 pending rows drain in 7 cron cycles
// (~35 min at every-5-min cadence).

import { createAdminClient } from '../_shared/supabase.ts'
import { forwardGeocode, reverseGeocode } from '../_shared/neighborhoods.ts'
import type { EventInsert } from '../_shared/types.ts'
import type {
  Candidate,
  ClassifyCandidate,
  ExtractCandidate,
  NormalizedEvent,
  ProcessStats,
} from '../sync-curated-events/types.ts'
import {
  claimBatch,
  completeCandidate,
  deferForRateLimit,
  markPermanentFail,
  type QueueRow,
} from '../sync-curated-events/queue.ts'
import { classifyEvent } from '../sync-curated-events/classify.ts'
import { extractEvent } from '../sync-curated-events/extract.ts'
import { mapWithConcurrency } from '../sync-curated-events/concurrency.ts'
import { LLM_CONCURRENCY, CLAIM_LIMIT } from '../sync-curated-events/concurrency-config.ts'
import { isRetryableModelError } from '../sync-curated-events/models.ts'
import { parseNyLocalIso } from '../sync-curated-events/time.ts'

export type RunProcessResult = ProcessStats & { queue_depth_after: number }

export async function runProcess(): Promise<RunProcessResult> {
  const supabase = createAdminClient()
  const stats: ProcessStats = {
    claimed: 0,
    upserted: 0,
    llm_dropped: 0,
    rate_limited: 0,
    geocode_dropped: 0,
    failed_permanent: 0,
    deduped: 0,
    errors: [],
  }

  const rows = await claimBatch(supabase, CLAIM_LIMIT)
  stats.claimed = rows.length
  if (rows.length === 0) {
    return { ...stats, queue_depth_after: await queueDepth(supabase) }
  }

  // Per-row processing runs in parallel up to LLM_CONCURRENCY. Each worker
  // handles its row end-to-end: LLM call → geocode-check → upsert or
  // reject-with-reason. Errors captured per-row.
  const geoCache = new Map<string, { neighborhood: string | null; borough: string | null }>()

  await mapWithConcurrency(
    rows,
    LLM_CONCURRENCY,
    async (row) => {
      try {
        const outcome = await processRow(supabase, row, geoCache)
        applyOutcome(stats, outcome)
      } catch (err) {
        // Uncaught exception outside processRow's own error paths (rare —
        // usually a DB error while completing/deferring). Give the row
        // another shot on the next cron.
        stats.errors.push(`row ${row.id}: ${err instanceof Error ? err.message : String(err)}`)
        try {
          await deferForRateLimit(supabase, row, `processor exception: ${err instanceof Error ? err.message : String(err)}`)
          stats.rate_limited++
        } catch { /* swallow — row stays 'processing', next cron will re-claim if next_retry_at passes */ }
      }
    },
    stats.errors,
  )

  return { ...stats, queue_depth_after: await queueDepth(supabase) }
}

// ---------- per-row processing ---------- //

type Outcome =
  | { kind: 'upserted' }
  | { kind: 'llm_dropped' }
  | { kind: 'rate_limited' }
  | { kind: 'geocode_dropped' }
  | { kind: 'deduped' }
  | { kind: 'failed_permanent'; error: string }

async function processRow(
  supabase: ReturnType<typeof createAdminClient>,
  row: QueueRow,
  geoCache: Map<string, { neighborhood: string | null; borough: string | null }>,
): Promise<Outcome> {
  const candidate = row.candidate as Candidate

  // Build the pre-geocode NormalizedEvent + resolved category + description.
  let normalizedish: {
    event: NormalizedEvent
    category: import('../_shared/event-categories.ts').EventCategory
    description: string | null
  } | { rateLimited: true; error: string } | { permanent: string }

  try {
    if (candidate.kind === 'classify') {
      normalizedish = await runClassify(candidate)
    } else {
      normalizedish = await runExtract(candidate)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // Rate-limited OR free-tier-gated: every fallback model refused, so defer
    // with backoff instead of failing the row on its first attempt.
    if (isRetryableModelError(err)) {
      const decision = await deferForRateLimit(supabase, row, message)
      return decision === 'retry' ? { kind: 'rate_limited' } : { kind: 'failed_permanent', error: message }
    }
    await markPermanentFail(supabase, row.id, `LLM call: ${message}`)
    return { kind: 'failed_permanent', error: message }
  }

  if ('rateLimited' in normalizedish) {
    const decision = await deferForRateLimit(supabase, row, normalizedish.error)
    return decision === 'retry' ? { kind: 'rate_limited' } : { kind: 'failed_permanent', error: normalizedish.error }
  }
  if ('permanent' in normalizedish) {
    await markPermanentFail(supabase, row.id, normalizedish.permanent)
    return { kind: 'failed_permanent', error: normalizedish.permanent }
  }

  const { event, category, description } = normalizedish

  // Cross-source dedup: NYC Parks events are also NYC-gov public events; skip
  // one that the nyc_gov source already covers the same day with a matching
  // title, so we don't show the same event twice.
  if (event.source === 'nyc_parks' && (await isDupeOfNycGov(supabase, event))) {
    await completeCandidate(supabase, row.id)
    return { kind: 'deduped' }
  }

  const pinned = await ensureCoordinates(event, geoCache)
  if (!pinned) {
    await markPermanentFail(supabase, row.id, 'no neighborhood after geocode')
    return { kind: 'geocode_dropped' }
  }

  const insert: EventInsert = {
    title: event.title,
    description,
    date: event.date,
    venue_name: pinned.venue_name,
    borough: pinned.borough,
    cover_image_url: null,
    external_url: event.external_url,
    external_id: event.external_id,
    source: event.source,
    latitude: pinned.latitude,
    longitude: pinned.longitude,
    neighborhood: pinned.neighborhood,
    street_address: pinned.street_address,
    admission_type: event.admission_type,
    visibility: 'public',
    category,
  }

  const { error } = await supabase
    .from('events')
    .upsert(insert, { onConflict: 'source,external_id' })
  if (error) {
    await markPermanentFail(supabase, row.id, `upsert: ${error.message}`)
    return { kind: 'failed_permanent', error: error.message }
  }

  await completeCandidate(supabase, row.id)
  return { kind: 'upserted' }
}

// ---------- classify path (structured candidate) ---------- //

async function runClassify(candidate: ClassifyCandidate) {
  // Fast-path: trusted, pre-categorized sources skip the rate-limited LLM.
  // The adapter has already dropped non-events, so relevance is assumed and
  // the category comes straight from the candidate. Description is kept as-is.
  if (candidate.preClassified) {
    return {
      event: candidate.event,
      category: candidate.preClassified.category,
      description: candidate.event.description,
    }
  }
  const verdict = await classifyEvent({
    title: candidate.event.title,
    description: candidate.event.description,
    eventType: candidate.event.event_type,
    audience: candidate.event.audience,
    venueName: candidate.event.venue_name,
    source: candidate.event.source_display_name,
  })
  if (!verdict) return { permanent: 'classify returned null' } as const
  if (!verdict.relevant) return { permanent: `not relevant: ${verdict.reason}` } as const
  return {
    event: candidate.event,
    category: verdict.suggestedCategory,
    description: verdict.polishedDescription ?? candidate.event.description,
  }
}

// ---------- extract path (HTML candidate) ---------- //

async function runExtract(candidate: ExtractCandidate) {
  const extracted = await extractEvent({
    sourceDisplayName: candidate.source_display_name,
    pageText: candidate.page_text,
    pageUrl: candidate.page_url,
    dateHint: candidate.date_hint,
    venueHint: candidate.venue_hint,
  })
  if (!extracted) return { permanent: 'extract returned null' } as const
  if (!extracted.relevant) return { permanent: `not relevant: ${extracted.reason}` } as const

  // Merge extract output with adapter's partial: prefer extract when it
  // gives a value, fall back to partial. Slug-derived date (BPL) beats
  // extract's date because the URL is authoritative for BPL.
  const dateFromExtract = extracted.dateIso ? parseNyLocalIso(extracted.dateIso) : null
  const dateIso = candidate.partial.date ?? dateFromExtract?.toISOString() ?? null
  if (!dateIso) return { permanent: 'no usable date from extract or slug' } as const

  const event: NormalizedEvent = {
    source: candidate.source,
    external_id: candidate.external_id,
    title: extracted.title,
    description: extracted.description,
    date: dateIso,
    venue_name: extracted.venueName ?? candidate.partial.venue_name ?? candidate.source_display_name,
    street_address: extracted.address,
    borough: candidate.partial.borough,
    latitude: candidate.partial.latitude,
    longitude: candidate.partial.longitude,
    neighborhood: candidate.partial.neighborhood,
    admission_type: extracted.admissionType,
    external_url: candidate.page_url,
    event_type: null,
    audience: null,
    source_display_name: candidate.source_display_name,
  }

  return {
    event,
    category: extracted.suggestedCategory,
    description: extracted.description,
  }
}

// ---------- geocode fallback chain ---------- //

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

// ---------- helpers ---------- //

function applyOutcome(stats: ProcessStats, outcome: Outcome): void {
  switch (outcome.kind) {
    case 'upserted': stats.upserted++; break
    case 'llm_dropped': stats.llm_dropped++; break
    case 'rate_limited': stats.rate_limited++; break
    case 'geocode_dropped': stats.geocode_dropped++; break
    case 'deduped': stats.deduped++; break
    case 'failed_permanent':
      stats.failed_permanent++
      stats.errors.push(outcome.error)
      break
  }
}

async function queueDepth(supabase: ReturnType<typeof createAdminClient>): Promise<number> {
  const { count } = await supabase
    .from('event_ingest_queue')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
  return count ?? 0
}

// ---------- cross-source dedup (NYC Parks × nyc_gov) ---------- //

function normalizeTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

// Same-ish title: normalized equality, or one clearly contains the other
// (guards against trivially-short substrings).
function titlesMatch(a: string, b: string): boolean {
  if (!a || !b) return false
  if (a === b) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  return short.length >= 8 && long.includes(short)
}

// True when an nyc_gov event exists within ±12h of this event with a matching
// title — i.e. the same NYC-gov happening from the other source.
async function isDupeOfNycGov(
  supabase: ReturnType<typeof createAdminClient>,
  event: NormalizedEvent,
): Promise<boolean> {
  const d = new Date(event.date)
  const lo = new Date(d.getTime() - 12 * 3_600_000)
  const hi = new Date(d.getTime() + 12 * 3_600_000)
  const { data } = await supabase
    .from('events')
    .select('title')
    .eq('source', 'nyc_gov')
    .gte('date', lo.toISOString())
    .lte('date', hi.toISOString())
  const norm = normalizeTitle(event.title)
  for (const r of data ?? []) {
    if (titlesMatch(norm, normalizeTitle((r as { title: string }).title))) return true
  }
  return false
}
