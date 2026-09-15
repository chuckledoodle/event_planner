// Sync Ticketmaster events into public.events.
// Scheduled by pg_cron; can also be invoked manually via `supabase functions invoke`.
// Query param ?test=true limits to the first page for quick verification.

import { createAdminClient } from '../_shared/supabase.ts'
import { reverseGeocode } from '../_shared/neighborhoods.ts'
import { classifyEvent, isKidFamilyEvent, isTicketProductListing, type EventCategory } from '../_shared/event-categories.ts'
import { finishRun, startRun, sweepIfSafe, type RunStats } from '../_shared/sync-run.ts'
import type { EventInsert, EventSource } from '../_shared/types.ts'

type TmImage = {
  url: string
  ratio?: string
  width?: number
  height?: number
  fallback?: boolean
}

type TmVenue = {
  name?: string
  address?: { line1?: string }
  postalCode?: string
  location?: { latitude?: string; longitude?: string }
}

type TmClassification = {
  segment?: { name?: string }
  genre?: { name?: string }
}

type TmEvent = {
  id: string
  name: string
  url: string
  dates: {
    start: {
      localDate?: string
      dateTime?: string
      dateTBD?: boolean
      dateTBA?: boolean
      timeTBA?: boolean          // real event, time not yet announced
      noSpecificTime?: boolean   // timed-entry attraction (stadium/museum tours)
    }
    status?: { code: string }
    // One start time but a multi-day span: a pass or membership, not a night out.
    spanMultipleDays?: boolean
  }
  images?: TmImage[]
  classifications?: TmClassification[]
  _embedded?: { venues?: TmVenue[] }
}

// Map Ticketmaster's own segment/genre to our category — far more reliable than
// keyword-guessing for the ~75% of TM events that carry a genre. Returns 'drop'
// for events to exclude, or null to fall back to the keyword classifier
// (Undefined / Miscellaneous segments, or ambiguous Arts & Theatre genres we
// deliberately don't force into theater).
function tmCategory(item: TmEvent): EventCategory | 'drop' | null {
  const c = item.classifications?.[0]
  const seg = c?.segment?.name
  const gen = c?.genre?.name
  switch (seg) {
    case 'Music':
      return gen === 'Dance/Electronic' ? 'nightlife' : 'music'
    case 'Film':
      return 'film'
    case 'Sports':
      return 'sports'
    case 'Arts & Theatre':
      switch (gen) {
        case 'Theatre':
        case 'Musical':
        case 'Opera':
        case 'Ballet':
        case 'Dance':
          return 'theater'
        case 'Fine Art':
          return 'art'
        case 'Comedy':
          return 'comedy'
        case "Children's Theatre":
          return 'drop'   // kids/family — out of scope
        // Performance Art, Magic & Illusion, Circus & Specialty Acts,
        // Spectacular, Variety, Miscellaneous → let the title decide.
        default:
          return null
      }
    default:  // Miscellaneous, Undefined, or no classification
      return null
  }
}

type TmResponse = {
  _embedded?: { events?: TmEvent[] }
  page: { size: number; totalElements: number; totalPages: number; number: number }
}

const ZIP_BOROUGH: [string, string][] = [
  ['100', 'Manhattan'],
  ['101', 'Manhattan'],
  ['102', 'Manhattan'],
  ['104', 'Bronx'],
  ['103', 'Staten Island'],
  ['112', 'Brooklyn'],
  ['113', 'Queens'],
  ['114', 'Queens'],
  ['116', 'Queens'],
]

function zipToBorough(zip: string | undefined): string | null {
  if (!zip) return null
  const prefix = zip.slice(0, 3)
  return ZIP_BOROUGH.find(([p]) => p === prefix)?.[1] ?? null
}

function bestImage(images: TmImage[] | undefined): string | null {
  if (!images?.length) return null
  const candidates = images.filter(img => img.ratio === '16_9' && !img.fallback)
  const pool = candidates.length > 0 ? candidates : images
  return pool.reduce((best, img) => ((img.width ?? 0) > (best.width ?? 0) ? img : best)).url
}

const PAGE_SIZE = 200
// Ticketmaster deep-paging limit: size * page < 1000, so max 5 pages at size=200.
const MAX_PAGES = 5

type FetchResult = {
  events: EventInsert[]
  stats: RunStats
  /** The sweep window: [now, coveredUntil). Narrower than the 60-day
   *  request when the deep-paging cap truncated the result. */
  windowStart: Date
  windowEnd: Date
  complete: boolean
}

async function fetchTicketmasterEvents(apiKey: string, seenAt: string, maxPages = MAX_PAGES): Promise<FetchResult> {
  const now = new Date()
  const end = new Date(now)
  end.setDate(end.getDate() + 60)

  const events: EventInsert[] = []
  const stats: RunStats = { fetched: 0, upserted: 0, cancelled: 0, geocode_failed: 0, filtered: 0 }
  const seen = new Set<string>()
  let page = 0
  let totalPages = 1
  let reportedPages = 1
  let lastDate: string | null = null

  while (page < totalPages && page < maxPages) {
    const url = new URL('https://app.ticketmaster.com/discovery/v2/events.json')
    url.searchParams.set('apikey', apiKey)
    url.searchParams.set('city', 'New York')
    url.searchParams.set('stateCode', 'NY')
    url.searchParams.set('countryCode', 'US')
    url.searchParams.set('startDateTime', now.toISOString().split('.')[0] + 'Z')
    url.searchParams.set('endDateTime', end.toISOString().split('.')[0] + 'Z')
    url.searchParams.set('size', String(PAGE_SIZE))
    url.searchParams.set('page', String(page))
    url.searchParams.set('sort', 'date,asc')

    const res = await fetch(url.toString())
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Ticketmaster API ${res.status}: ${body}`)
    }

    const data: TmResponse = await res.json()
    reportedPages = data.page.totalPages
    totalPages = Math.min(reportedPages, MAX_PAGES)

    for (const item of data._embedded?.events ?? []) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      stats.fetched++
      const cancelled = item.dates.status?.code === 'canceled'
      if (item.dates.start.dateTBD || item.dates.start.dateTBA) {
        stats.filtered++
        continue
      }
      // No start time (timeTBA / noSpecificTime): skip rather than store a
      // midnight placeholder. timeTBA rows come back once TM posts a time.
      const date = item.dates.start.dateTime
      if (!date) {
        stats.filtered++
        continue
      }
      if (isKidFamilyEvent(item.name)) {   // kids/family out of scope
        stats.filtered++
        continue
      }
      // Ticket products (season memberships, plans, parking, suites) show up
      // as events with a season-long span. Either signal drops them.
      if (item.dates.spanMultipleDays || isTicketProductListing(item.name)) {
        stats.filtered++
        continue
      }

      // Prefer Ticketmaster's own genre; 'drop' excludes (e.g. Children's
      // Theatre), null falls back to the keyword classifier below.
      const tmCat = tmCategory(item)
      if (tmCat === 'drop') {
        stats.filtered++
        continue
      }

      const venue = item._embedded?.venues?.[0]
      lastDate = date

      const rawLat = venue?.location?.latitude
      const rawLng = venue?.location?.longitude
      const lat = rawLat ? parseFloat(rawLat) : null
      const lng = rawLng ? parseFloat(rawLng) : null
      if (lat === null || lng === null) {
        stats.geocode_failed++
        continue
      }

      // Reverse-geocode via Mapbox to get neighborhood + borough. Also
      // enforces the NYC-bbox rejection — if Ticketmaster hands us coords
      // outside the NYC/NJ box, reverseGeocode returns null and we skip.
      // The neighborhood requirement is the Discover-eligibility gate.
      const labels = await reverseGeocode(lat, lng)
      if (!labels || !labels.neighborhood) {
        stats.geocode_failed++
        continue
      }

      if (cancelled) stats.cancelled++

      const venueName = venue?.name ?? venue?.address?.line1 ?? ''
      events.push({
        last_seen_at: seenAt,
        cancelled_at: cancelled ? seenAt : null,
        title: item.name,
        description: '',
        date,
        venue_name: venueName,
        borough: labels.borough ?? zipToBorough(venue?.postalCode),
        cover_image_url: bestImage(item.images),
        external_url: item.url,
        external_id: item.id,
        source: 'ticketmaster' as EventSource,
        latitude: lat,
        longitude: lng,
        neighborhood: labels.neighborhood,
        street_address: null,
        admission_type: 'ticket_paid',
        visibility: 'public',
        category: tmCat ?? classifyEvent({ title: item.name, venueName, source: 'ticketmaster' }),
      })
    }

    page++
  }

  // Deep-paging cap: when the API has more pages than we may read, the
  // result is sorted by date, so everything before the last date we saw
  // is fully covered and anything after it is unknown. Sweep only the
  // covered part.
  const truncated = reportedPages > maxPages
  const windowEnd = truncated && lastDate ? new Date(lastDate) : end
  return { events, stats, windowStart: now, windowEnd, complete: page >= totalPages }
}

Deno.serve(async (req) => {
  const apiKey = Deno.env.get('TICKETMASTER_API_KEY')
  if (!apiKey) return new Response(JSON.stringify({ error: 'TICKETMASTER_API_KEY not set' }), { status: 500 })

  const supabase = createAdminClient()
  const run = await startRun(supabase, 'ticketmaster')

  try {
    const test = new URL(req.url).searchParams.get('test') === 'true'
    const result = await fetchTicketmasterEvents(apiKey, run.startedAt.toISOString(), test ? 1 : MAX_PAGES)

    const { data, error } = await supabase
      .from('events')
      .upsert(result.events, { onConflict: 'source,external_id' })
      .select('id')

    if (error) {
      await finishRun(supabase, run, { ...result.stats, ok: false, error: error.message })
      return new Response(JSON.stringify({ error: error.message }), { status: 500 })
    }
    result.stats.upserted = data?.length ?? 0

    const sweep = test
      ? { hidden: 0, swept: false, reason: 'test_run' }
      : await sweepIfSafe(supabase, 'ticketmaster', run, {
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
