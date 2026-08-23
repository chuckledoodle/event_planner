// Elsewhere adapter. elsewhere.club is a Pages-router Next.js app that
// server-renders its full programme into a single __NEXT_DATA__ JSON blob
// (props.pageProps.initialEventData.events) — clean structured events with
// ISO start dates, room, genre, and a `type` of 'club' | 'live'. We paginate
// via ?page=N until hasNextPage is false (or we pass the window) and normalize
// each into a ClassifyCandidate. Pre-categorized from `type`, so the LLM is
// skipped (fast-path): club nights → nightlife, live shows → music.

import type { EventAdmissionType } from '../../_shared/types.ts'
import { classifyEvent, type EventCategory } from '../../_shared/event-categories.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import { fetchText } from '../fetch-html.ts'

const ORIGIN = 'https://www.elsewhere.club'
// 599 Johnson Ave, Bushwick. Coords pin the map; neighborhood is left to the
// processor's reverse-geocode so it matches the rest of the events table.
const VENUE = { name: 'Elsewhere', street_address: '599 Johnson Avenue, Brooklyn, NY 11237', borough: 'Brooklyn', lat: 40.70967, lng: -73.923279 }
const MAX_PAGES = 8               // ~36 events/page → covers a deep window
const ELSEWHERE_MIN_DELAY_MS = 2_000

type ElsewhereEvent = {
  id?: number | string
  slug?: string
  name?: string
  description?: string | null
  start_date?: string            // ISO w/ offset
  type?: string                  // 'club' | 'live'
  genres?: string[]
  venues?: ({ name?: string } | string)[]
  ticket_url?: string
  sold_out?: boolean
  representative_ticket_price?: number | null   // cents
}

type PageData = {
  events: ElsewhereEvent[]
  hasNextPage?: boolean
}

function parseNextData(html: string): PageData | null {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return null
  try {
    const data = JSON.parse(m[1]) as { props?: { pageProps?: { initialEventData?: PageData } } }
    return data.props?.pageProps?.initialEventData ?? null
  } catch {
    return null
  }
}

function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null
  return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || null
}

// `type` is the authoritative signal (club vs live); genre and the keyword
// classifier are only fallbacks when it's missing.
function category(ev: ElsewhereEvent): EventCategory {
  const t = ev.type?.toLowerCase()
  if (t === 'club') return 'nightlife'
  if (t === 'live') return 'music'
  if (ev.genres?.some((g) => g.toLowerCase() === 'electronic')) return 'nightlife'
  const c = classifyEvent({ title: ev.name ?? '', venueName: VENUE.name, source: 'elsewhere' })
  return c === 'community' ? 'music' : c
}

function admission(ev: ElsewhereEvent): EventAdmissionType | null {
  if (typeof ev.representative_ticket_price === 'number') {
    return ev.representative_ticket_price > 0 ? 'ticket_paid' : 'walk_in'
  }
  return ev.ticket_url ? 'ticket_paid' : null
}

function normalize(ev: ElsewhereEvent, opts: FetchOptions): ClassifyCandidate | null {
  if (!ev.name || !ev.start_date) return null
  const start = new Date(ev.start_date)
  if (Number.isNaN(start.getTime())) return null
  if (start < opts.windowStart || start > opts.windowEnd) return null

  const externalId = `elsewhere:${ev.id ?? ev.slug}`
  if (opts.seenExternalIds.has(externalId)) return null

  const room = (ev.venues ?? []).map((v) => (typeof v === 'string' ? v : v?.name)).filter(Boolean)[0] ?? null
  const event: NormalizedEvent = {
    source: 'elsewhere',
    external_id: externalId,
    title: stripHtml(ev.name) ?? ev.name,
    description: stripHtml(ev.description ?? null),
    date: start.toISOString(),
    venue_name: VENUE.name,
    street_address: VENUE.street_address,
    borough: VENUE.borough,
    latitude: VENUE.lat,
    longitude: VENUE.lng,
    neighborhood: null,               // processor reverse-geocodes from coords
    admission_type: admission(ev),
    external_url: ev.ticket_url ?? `${ORIGIN}/events`,
    event_type: room ? `${ev.type ?? 'event'} · ${room}` : ev.type ?? null,
    audience: ev.genres?.join(', ') || null,
    source_display_name: VENUE.name,
  }
  return { kind: 'classify', source: 'elsewhere', external_id: externalId, event, preClassified: { category: category(ev) } }
}

export async function fetchElsewhereEvents(opts: FetchOptions): Promise<Candidate[]> {
  const maxPages = opts.maxPages === 1 ? 1 : MAX_PAGES
  const out: ClassifyCandidate[] = []
  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1 ? `${ORIGIN}/events` : `${ORIGIN}/events?page=${page}`
    let data: PageData | null
    try {
      data = parseNextData(await fetchText(url, { minDelayMs: ELSEWHERE_MIN_DELAY_MS }))
    } catch (err) {
      opts.errorSink?.push(`elsewhere p${page}: ${err instanceof Error ? err.message : String(err)}`)
      break
    }
    if (!data || data.events.length === 0) break

    let pastWindow = 0
    for (const ev of data.events) {
      const cand = normalize(ev, opts)
      if (cand) out.push(cand)
      // Events are date-ascending; count how many run past the window so we can
      // stop paginating once the whole page is beyond it.
      else if (ev.start_date && new Date(ev.start_date) > opts.windowEnd) pastWindow++
    }
    if (!data.hasNextPage || pastWindow === data.events.length) break
  }
  return out
}
