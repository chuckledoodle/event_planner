// Sync NYC.gov calendar events into public.events.
// Scheduled by pg_cron; can also be invoked manually via `supabase functions invoke`.
// Query param ?test=true limits to page 1 for quick verification.
//
// Lifecycle (see migration 20260908200000): every upsert stamps
// last_seen_at; a feed item flagged cancelled is upserted with
// cancelled_at rather than skipped; after a complete, healthy run, rows in
// the fetched window that were not seen are hidden (never deleted). Each
// run writes a sync_runs row.

import { createAdminClient } from '../_shared/supabase.ts'
import { forwardGeocode, reverseGeocode, type ForwardResult } from '../_shared/neighborhoods.ts'
import { resolveParkVenue } from '../_shared/nyc-parks.ts'
import { classifyEvent, isCivicNoticeEvent, isKidFamilyEvent } from '../_shared/event-categories.ts'
import { finishRun, startRun, sweepIfSafe, type RunStats } from '../_shared/sync-run.ts'
import type { EventInsert, EventSource } from '../_shared/types.ts'

type NycItem = {
  id: number
  guid: string
  sequence: number
  name: string
  desc?: string
  shortDesc?: string
  startDate: string
  allDay?: boolean   // notices/promotions (pools open, Broadway Week); startDate is 00:01 local
  location?: string
  address?: string
  boroughs: string[]
  imageUrl?: string
  permalink: string
  canceled: boolean
}

type NycResponse = {
  items: NycItem[]
  pagination: { currentPage: number; numPages: number }
}

const BOROUGH_MAP: Record<string, string> = {
  Mn: 'Manhattan',
  Bk: 'Brooklyn',
  Qn: 'Queens',
  Bx: 'Bronx',
  SI: 'Staten Island',
}

const WINDOW_DAYS = 60
// A title+venue that posts on this many distinct days in the window is a
// standing listing ("Ongoing Museum Exhibit", daily pickleball), not an
// event: it would put the same pin on the map every day.
const REPEAT_DAYS_LIMIT = 14

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&hellip;/g, '...')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

function formatApiDate(date: Date, endOfDay: boolean): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const y = date.getFullYear()
  return `${m}/${d}/${y}+${endOfDay ? '11:59+PM' : '12:00+AM'}`
}

type FetchResult = {
  events: EventInsert[]
  stats: RunStats
  /** Every page the API reported was fetched. */
  complete: boolean
  windowStart: Date
  windowEnd: Date
}

async function fetchNycEvents(apiKey: string, seenAt: string, maxPages = Infinity): Promise<FetchResult> {
  const now = new Date()
  const end = new Date(now)
  end.setDate(end.getDate() + WINDOW_DAYS)

  const startDate = formatApiDate(now, false)
  const endDate = formatApiDate(end, true)

  const seen = new Set<string>()
  const items: NycItem[] = []
  const events: EventInsert[] = []
  const stats: RunStats = { fetched: 0, upserted: 0, cancelled: 0, geocode_failed: 0, filtered: 0, park_resolved: 0, repeats_skipped: 0 }
  let page = 1
  let numPages = 1

  while (page <= numPages && page <= maxPages) {
    const res = await fetch(
      `https://api.nyc.gov/calendar/search?startDate=${startDate}&endDate=${endDate}&sort=DATE&agency=nyc_gov&categoryOperator=OR&pageNumber=${page}`,
      { headers: { 'Ocp-Apim-Subscription-Key': apiKey } }
    )

    if (!res.ok) throw new Error(`NYC API ${res.status}`)

    const data: NycResponse = await res.json()
    numPages = data.pagination.numPages

    for (const item of data.items) {
      if (seen.has(item.guid)) continue
      seen.add(item.guid)
      stats.fetched++
      items.push(item)
    }

    page++
  }

  // Standing listings: same title at the same place on REPEAT_DAYS_LIMIT+ days.
  const daysByListing = new Map<string, Set<string>>()
  const listingKey = (it: NycItem) =>
    `${it.name.toLowerCase().replace(/\s+/g, ' ').trim()}|${(it.address || it.location || '').toLowerCase().replace(/\s+/g, ' ').trim()}`
  for (const it of items) {
    const k = listingKey(it)
    const d = daysByListing.get(k) ?? new Set<string>()
    d.add(it.startDate.slice(0, 10))
    daysByListing.set(k, d)
  }

  // Park centroids are shared by many events; one reverse geocode per park.
  const parkGeoCache = new Map<string, ForwardResult | null>()
  async function parkGeo(name: string, lat: number, lng: number, borough: string): Promise<ForwardResult | null> {
    if (parkGeoCache.has(name)) return parkGeoCache.get(name)!
    const labels = await reverseGeocode(lat, lng)
    const geo = labels?.neighborhood ? { lat, lng, neighborhood: labels.neighborhood, borough } : null
    parkGeoCache.set(name, geo)
    return geo
  }

  {
    for (const item of items) {
      if ((daysByListing.get(listingKey(item))?.size ?? 0) >= REPEAT_DAYS_LIMIT) {
        stats.repeats_skipped!++
        stats.filtered++
        continue
      }
      if (item.allDay || isKidFamilyEvent(item.name) || isCivicNoticeEvent(item.name)) {
        stats.filtered++
        continue
      }
      const borough = BOROUGH_MAP[item.boroughs?.[0]]
      if (!borough) {
        stats.filtered++
        continue
      }

      // Feed strings carry HTML entities ("St. John&rsquo;s"); decode for display.
      const addressStr = stripHtml(item.location || item.address || '')
      // Park / recreation-center names resolve offline (Mapbox can't place
      // them); everything else goes through Mapbox as before.
      const park = resolveParkVenue(item.address, borough) ?? resolveParkVenue(item.location, borough)
      let geo: ForwardResult | null = null
      if (park) {
        geo = await parkGeo(park.name, park.lat, park.lng, borough)
        if (geo) stats.park_resolved!++
      }
      if (!geo && addressStr) geo = await forwardGeocode(addressStr, borough)
      // Non-user events must be pinnable AND land in a named neighborhood —
      // the neighborhood requirement is the Discover-eligibility gate,
      // enforced at ingest so we don't spend downstream storage on rows the
      // app will never surface.
      if (!geo || !geo.neighborhood) {
        stats.geocode_failed++
        continue
      }

      if (item.canceled) stats.cancelled++

      events.push({
        title: item.name,
        description: item.desc ? stripHtml(item.desc) : (item.shortDesc ?? null),
        date: item.startDate,
        venue_name: addressStr,
        borough,
        cover_image_url: item.imageUrl ?? null,
        external_url: item.permalink,
        external_id: item.guid,
        source: 'nyc_gov' as EventSource,
        latitude: geo.lat,
        longitude: geo.lng,
        neighborhood: geo.neighborhood,
        street_address: null,
        admission_type: null,
        visibility: 'public',
        category: classifyEvent({ title: item.name, venueName: addressStr, source: 'nyc_gov' }),
        last_seen_at: seenAt,
        cancelled_at: item.canceled ? seenAt : null,
      })
    }
  }

  return { events, stats, complete: page > numPages, windowStart: now, windowEnd: end }
}

Deno.serve(async (req) => {
  const apiKey = Deno.env.get('NYC_GOV_API_KEY')
  if (!apiKey) return new Response(JSON.stringify({ error: 'NYC_GOV_API_KEY not set' }), { status: 500 })

  const supabase = createAdminClient()
  const run = await startRun(supabase, 'nyc_gov')

  try {
    const test = new URL(req.url).searchParams.get('test') === 'true'
    const result = await fetchNycEvents(apiKey, run.startedAt.toISOString(), test ? 1 : Infinity)

    const { data, error } = await supabase
      .from('events')
      .upsert(result.events, { onConflict: 'source,external_id' })
      .select('id')

    if (error) {
      await finishRun(supabase, run, { ...result.stats, ok: false, error: error.message })
      return new Response(JSON.stringify({ error: error.message }), { status: 500 })
    }
    result.stats.upserted = data?.length ?? 0

    // A test run fetches one page: never sweep on that.
    const sweep = test
      ? { hidden: 0, swept: false, reason: 'test_run' }
      : await sweepIfSafe(supabase, 'nyc_gov', run, {
          windowStart: result.windowStart,
          windowEnd: result.windowEnd,
          fetched: result.stats.fetched,
          complete: result.complete,
        })

    await finishRun(supabase, run, {
      ...result.stats,
      ok: true,
      hidden: sweep.hidden,
      swept: sweep.swept,
      sweep_skipped_reason: sweep.reason,
    })

    return new Response(JSON.stringify({ synced: result.stats.upserted, ...result.stats, ...sweep }), {
      headers: { 'content-type': 'application/json' },
    })
  } catch (err) {
    await finishRun(supabase, run, { ok: false, error: String(err) })
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 })
  }
})
