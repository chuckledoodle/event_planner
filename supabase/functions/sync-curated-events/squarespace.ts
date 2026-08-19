// Generic ingester for Squarespace event collections. Any Squarespace
// collection page returns JSON when you append ?format=json; event collections
// expose an `upcoming` array of items with epoch-ms start/end, HTML body, and
// an embedded location. We normalize each into a ClassifyCandidate — the LLM
// only judges relevance + category + polish; date/venue/coords come from here.
//
// Two venue modes:
//   - embedded: use each item's own location (good when the source sets it
//     correctly per event, e.g. Brooklyn Comedy Collective / Eris rooms).
//   - fixedVenue: pin every event to one venue (for single-location sources
//     whose Squarespace location is unset or misconfigured, e.g. Freddy's).
// Either way neighborhood is left null so the processor's reverse-geocode
// assigns a label consistent with the rest of the events table.

import type { EventSource, EventAdmissionType } from '../_shared/types.ts'
import type { EventCategory } from '../_shared/event-categories.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from './types.ts'
import { fetchText } from './fetch-html.ts'
import type { FixedVenue } from './venues/fixed-venue.ts'

export type { FixedVenue }

type SquarespaceLocation = {
  mapLat?: number
  mapLng?: number
  addressTitle?: string
  addressLine1?: string
  addressLine2?: string
}

export type SquarespaceItem = {
  id: string
  title: string
  fullUrl?: string          // relative path, e.g. /show-schedule/foo
  startDate: number         // epoch ms — an absolute UTC instant
  endDate?: number
  excerpt?: string
  body?: string
  location?: SquarespaceLocation
}

export type SquarespaceConfig = {
  source: EventSource
  sourceDisplayName: string
  collectionUrl: string                  // e.g. https://www.brooklyncc.com/show-schedule
  minDelayMs?: number
  admissionFor?: (item: SquarespaceItem) => EventAdmissionType | null
  fixedVenue?: FixedVenue                 // when set, per-item location is ignored
  // When set, the event is pre-categorized here (curated single-venue source)
  // and the processor skips the rate-limited LLM — see the preClassified
  // fast-path. Relevance is assumed.
  category?: (item: SquarespaceItem) => EventCategory
}

function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null
  return s
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&(?:ldquo|rdquo);/g, '"')
    .replace(/&(?:lsquo|rsquo);/g, "'")
    .replace(/\s+/g, ' ')
    .trim() || null
}

type ResolvedVenue = {
  venue_name: string
  street_address: string | null
  borough: string | null
  latitude: number
  longitude: number
}

function resolveVenue(item: SquarespaceItem, cfg: SquarespaceConfig): ResolvedVenue | null {
  if (cfg.fixedVenue) {
    const v = cfg.fixedVenue
    return {
      venue_name: v.name,
      street_address: v.street_address,
      borough: v.borough,
      latitude: v.latitude,
      longitude: v.longitude,
    }
  }
  const loc = item.location
  if (!loc || typeof loc.mapLat !== 'number' || typeof loc.mapLng !== 'number') return null
  const address = [loc.addressLine1, loc.addressLine2].filter(Boolean).join(', ') || null
  return {
    venue_name: loc.addressTitle?.trim() || cfg.sourceDisplayName,
    street_address: address,
    borough: null,
    latitude: loc.mapLat,
    longitude: loc.mapLng,
  }
}

export async function fetchSquarespaceEvents(
  cfg: SquarespaceConfig,
  opts: FetchOptions,
): Promise<Candidate[]> {
  const jsonUrl = cfg.collectionUrl + (cfg.collectionUrl.includes('?') ? '&' : '?') + 'format=json'
  const raw = await fetchText(jsonUrl, { accept: 'application/json', minDelayMs: cfg.minDelayMs })

  let data: { upcoming?: SquarespaceItem[]; items?: SquarespaceItem[] }
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error(`${cfg.sourceDisplayName}: ?format=json did not return JSON (${raw.slice(0, 80)})`)
  }
  // `upcoming` is the future-events array on event collections; fall back to
  // `items` for plain collections. (Pagination beyond the first page isn't
  // needed — the window filter trims well within one page's worth.)
  const items = Array.isArray(data.upcoming) ? data.upcoming
    : Array.isArray(data.items) ? data.items : []
  if (items.length === 0) return []

  // Test mode (runner sets maxPages=1): cap emitted candidates so a smoke
  // invoke doesn't enqueue the whole calendar.
  const testCap = opts.maxPages === 1 ? (opts.pageSize ?? 5) : Infinity

  const out: ClassifyCandidate[] = []
  for (const item of items) {
    if (out.length >= testCap) break
    if (!item || typeof item.startDate !== 'number' || !item.title) continue
    const start = new Date(item.startDate)
    if (Number.isNaN(start.getTime())) continue
    if (start < opts.windowStart || start > opts.windowEnd) continue

    const externalId = `${cfg.source}:${item.id}`
    if (opts.seenExternalIds.has(externalId)) continue

    const venue = resolveVenue(item, cfg)
    if (!venue) continue // no coordinates → can't pin on the map

    const fullUrl = item.fullUrl?.startsWith('http')
      ? item.fullUrl
      : new URL(item.fullUrl ?? '', cfg.collectionUrl).toString()

    const event: NormalizedEvent = {
      source: cfg.source,
      external_id: externalId,
      title: stripHtml(item.title) ?? item.title,
      description: stripHtml(item.body ?? item.excerpt ?? null),
      date: start.toISOString(),
      venue_name: venue.venue_name,
      street_address: venue.street_address,
      borough: venue.borough,
      latitude: venue.latitude,
      longitude: venue.longitude,
      neighborhood: null,
      admission_type: cfg.admissionFor?.(item) ?? null,
      external_url: fullUrl,
      event_type: null,
      audience: null,
      source_display_name: cfg.sourceDisplayName,
    }
    const candidate: ClassifyCandidate = { kind: 'classify', source: cfg.source, external_id: externalId, event }
    if (cfg.category) candidate.preClassified = { category: cfg.category(item) }
    out.push(candidate)
  }
  return out
}
