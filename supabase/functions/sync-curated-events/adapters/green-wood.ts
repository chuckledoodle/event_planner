// Green-Wood Cemetery adapter. WordPress site running The Events Calendar
// plugin, which exposes a public REST API at /wp-json/tribe/events/v1/events.
//
// Volume is low (a handful per week), always at the single Green-Wood venue,
// so no branch lookup, no geocoding, no HTML scraping.

import type { EventAdmissionType } from '../../_shared/types.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import { GREEN_WOOD } from '../venues/single-venue.ts'

const API_BASE = 'https://www.green-wood.com/wp-json/tribe/events/v1/events'
const PER_PAGE = 50
const DEFAULT_MAX_PAGES = 10

type TribeEvent = {
  id: number
  global_id: string
  title: string
  description: string
  excerpt: string
  url: string
  slug: string
  utc_start_date: string           // ISO UTC
  utc_end_date: string | null
  start_date: string               // local wall-clock
  end_date: string | null
  timezone: string
  all_day: boolean
  hide_from_listings: boolean
  is_virtual: boolean
  cost: string
  categories?: Array<{ name: string; slug: string }>
  tags?: Array<{ name: string; slug: string }>
  image?: { url?: string } | null
  venue?: unknown
}

type TribeResponse = {
  events: TribeEvent[]
  total?: number
  total_pages?: number
  next_rest_url?: string
}

function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null
  return s
    // Green-Wood's WordPress site uses the Stackable page builder, which
    // inlines <style> blocks throughout the description; drop them first
    // (also drop <script> for good measure).
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&hellip;/g, '...')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.\-]+/, '')     // drop leading punctuation left over from stripped tags
    .trim() || null
}

// Green-Wood almost always requires registration or a ticket — walk-in is
// not the norm even for free events. Parse the display cost to distinguish
// "reserve for free" from "buy a ticket."
function admissionFromCost(cost: string | null | undefined): EventAdmissionType {
  const c = (cost ?? '').trim().toLowerCase()
  if (!c || c === 'free' || c === 'no charge') return 'reserve'
  if (/\$|\bpaid\b/.test(c)) return 'ticket_paid'
  return 'reserve'
}

function categoryNames(ev: TribeEvent): string {
  const cats = ev.categories?.map((c) => c.name) ?? []
  const tags = ev.tags?.map((t) => t.name) ?? []
  return [...cats, ...tags].join(', ')
}

export async function fetchGreenWoodEvents(opts: FetchOptions): Promise<Candidate[]> {
  const pageSize = opts.pageSize ?? PER_PAGE
  const startIso = opts.windowStart.toISOString().slice(0, 19)
  const endIso = opts.windowEnd.toISOString().slice(0, 19)
  const maxPages = opts.maxPages ?? DEFAULT_MAX_PAGES

  const out: NormalizedEvent[] = []
  let page = 1
  while (page <= maxPages) {
    const params = new URLSearchParams({
      per_page: String(pageSize),
      page: String(page),
      start_date: startIso,
      end_date: endIso,
    })
    const res = await fetch(`${API_BASE}?${params}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) {
      // 400 with rest_events_invalid_page_number is the plugin's way of
      // signaling "no more pages." Any other non-2xx is a real failure.
      if (res.status === 400) break
      throw new Error(`Green-Wood API ${res.status}`)
    }
    const body: TribeResponse = await res.json()
    const events = body.events ?? []
    if (events.length === 0) break

    for (const ev of events) {
      if (ev.is_virtual) continue
      if (ev.hide_from_listings) continue
      if (ev.all_day) continue   // exhibitions / grounds hours, no start time
      const externalId = `green_wood:${ev.id}`
      if (opts.seenExternalIds.has(externalId)) continue

      const startsAt = new Date(ev.utc_start_date || ev.start_date)
      if (Number.isNaN(startsAt.getTime())) continue
      if (startsAt < opts.windowStart || startsAt > opts.windowEnd) continue

      out.push({
        source: 'green_wood',
        external_id: externalId,
        title: stripHtml(ev.title) ?? ev.title,
        description: stripHtml(ev.description ?? ev.excerpt),
        date: startsAt.toISOString(),
        venue_name: GREEN_WOOD.name,
        street_address: GREEN_WOOD.street_address,
        borough: GREEN_WOOD.borough,
        latitude: GREEN_WOOD.latitude,
        longitude: GREEN_WOOD.longitude,
        neighborhood: GREEN_WOOD.neighborhood,
        admission_type: admissionFromCost(ev.cost),
        external_url: ev.url,
        event_type: categoryNames(ev) || null,
        audience: null,
        source_display_name: 'Green-Wood Cemetery',
      })
    }

    // The Tribe API sometimes omits total_pages; rely on shrinking page size
    // and the next_rest_url signal.
    if (!body.next_rest_url && events.length < pageSize) break
    page++
  }

  return out.map<ClassifyCandidate>((event) => ({
    kind: 'classify',
    source: event.source,
    external_id: event.external_id,
    event,
  }))
}
