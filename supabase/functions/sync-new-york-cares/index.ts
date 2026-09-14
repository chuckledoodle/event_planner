// Sync New York Cares volunteer sessions into public.events.
// Scheduled by pg_cron (inactive until the cost pause lifts); can also be
// invoked manually via `supabase functions invoke`. Query param ?test=true
// limits to page 1 and never sweeps.
//
// Feed: docs/new-york-cares-api.md. Filtering: feed.ts. Pins: locate.ts.
// Lifecycle mirrors sync-nyc-events: every upsert stamps last_seen_at and,
// after a complete healthy run, rows in the window not seen are hidden.
// Full sessions stay in the feed with Capacity_Remaining__c = 0; we skip
// them, so a session that fills up is "unseen" and the sweep hides it,
// same as one the site pulled.

import { createAdminClient } from '../_shared/supabase.ts'
import { finishRun, startRun, sweepIfSafe, type RunStats } from '../_shared/sync-run.ts'
import type { EventInsert } from '../_shared/types.ts'
import {
  fetchSessions, normalizeBorough, sessionDescription, sessionTitle, sessionUrl, skipReason,
  type SkipReason,
} from './feed.ts'
import { locate, type LocateResult } from './locate.ts'

const SOURCE = 'new_york_cares' as const
// Sweep window. The feed publishes ~2 weeks ahead; 30 days covers anything
// we could have inserted from an earlier run.
const WINDOW_DAYS = 30
const FAILURE_SAMPLE = 25

type BuildResult = {
  events: EventInsert[]
  stats: RunStats
  skipped: Partial<Record<SkipReason, number>>
  partnerMapped: number
  geocodeFailures: string[]
}

async function buildEvents(seenAt: string, maxPages?: number): Promise<BuildResult & { complete: boolean }> {
  const now = new Date(seenAt)
  const feed = await fetchSessions(maxPages)

  const stats: RunStats = { fetched: feed.sessions.length, upserted: 0, cancelled: 0, geocode_failed: 0, filtered: 0 }
  const skipped: Partial<Record<SkipReason, number>> = {}
  const events: EventInsert[] = []
  const failures = new Set<string>()
  let partnerMapped = 0

  // Partners repeat across sessions; resolve each name once per run.
  const cache = new Map<string, Promise<LocateResult | null>>()
  const resolve = (name: string, borough: string) => {
    const key = `${name}|${borough}`
    let p = cache.get(key)
    if (!p) {
      p = locate(name, borough)
      cache.set(key, p)
    }
    return p
  }

  for (const s of feed.sessions) {
    const reason = skipReason(s, now)
    if (reason) {
      stats.filtered++
      skipped[reason] = (skipped[reason] ?? 0) + 1
      continue
    }
    const borough = normalizeBorough(s.Borough__c)!
    const locationName = (s.Location_Name__tl ?? s.CommunityPartnerName__tl ?? '').trim()
    const geo = locationName ? await resolve(locationName, borough) : null
    if (!geo) {
      stats.geocode_failed++
      if (locationName) failures.add(`${locationName} (${borough})`)
      continue
    }
    if (geo.via === 'partner') partnerMapped++

    events.push({
      title: sessionTitle(s),
      description: sessionDescription(s),
      date: s.Start_DateTime__c,
      venue_name: locationName,
      borough: geo.borough ?? borough,
      cover_image_url: null,
      external_url: sessionUrl(s),
      external_id: s.Id,
      source: SOURCE,
      latitude: geo.lat,
      longitude: geo.lng,
      neighborhood: geo.neighborhood,
      street_address: geo.streetAddress,
      // Signup on newyorkcares.org is required, so hide "Going" and show
      // the external CTA, same as reservation-only venues.
      admission_type: 'reserve',
      visibility: 'public',
      // Source-aware, like curated feeds: every row here is volunteering.
      category: 'volunteer',
      last_seen_at: seenAt,
      cancelled_at: null,
    })
  }

  return {
    events, stats, skipped, partnerMapped, complete: feed.complete,
    geocodeFailures: [...failures].slice(0, FAILURE_SAMPLE),
  }
}

Deno.serve(async (req) => {
  const supabase = createAdminClient()
  const run = await startRun(supabase, SOURCE)

  try {
    const test = new URL(req.url).searchParams.get('test') === 'true'
    const seenAt = run.startedAt.toISOString()
    const result = await buildEvents(seenAt, test ? 1 : undefined)

    const { data, error } = result.events.length
      ? await supabase.from('events').upsert(result.events, { onConflict: 'source,external_id' }).select('id')
      : { data: [], error: null }

    if (error) {
      await finishRun(supabase, run, { ...result.stats, ok: false, error: error.message })
      return new Response(JSON.stringify({ error: error.message }), { status: 500 })
    }
    result.stats.upserted = data?.length ?? 0

    const windowStart = run.startedAt
    const windowEnd = new Date(windowStart)
    windowEnd.setDate(windowEnd.getDate() + WINDOW_DAYS)

    const sweep = test
      ? { hidden: 0, swept: false, reason: 'test_run' }
      : await sweepIfSafe(supabase, SOURCE, run, {
          windowStart, windowEnd, fetched: result.stats.fetched, complete: result.complete,
        })

    await finishRun(supabase, run, {
      ...result.stats,
      ok: true,
      hidden: sweep.hidden,
      swept: sweep.swept,
      sweep_skipped_reason: sweep.reason,
    })

    return new Response(
      JSON.stringify({
        synced: result.stats.upserted,
        ...result.stats,
        ...sweep,
        skipped: result.skipped,
        partner_mapped: result.partnerMapped,
        // Feed names we could not pin. Verified addresses go in partners.json.
        geocode_failures: result.geocodeFailures,
      }),
      { headers: { 'content-type': 'application/json' } },
    )
  } catch (err) {
    await finishRun(supabase, run, { ok: false, error: String(err) })
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 })
  }
})
