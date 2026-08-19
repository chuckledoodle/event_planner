// Generic ingester for venues that embed schema.org Event data as JSON-LD in
// their listing page (<script type="application/ld+json">). Many event CMSes
// (incl. Squarespace event blocks) emit an array of Event / ComedyEvent /
// MusicEvent objects with name, startDate (ISO 8601 w/ offset — an absolute
// instant), url, location, and offers. We normalize each into a
// ClassifyCandidate; the LLM only judges relevance + category + polish.
//
// Venue modes mirror squarespace.ts: fixedVenue for single-location sources,
// otherwise the JSON-LD location's postal address (forward-geocoded by the
// processor).

import type { EventSource, EventAdmissionType } from '../_shared/types.ts'
import type { EventCategory } from '../_shared/event-categories.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from './types.ts'
import { fetchHtml } from './fetch-html.ts'
import type { FixedVenue } from './venues/fixed-venue.ts'

type SchemaAddress = {
  streetAddress?: string
  addressLocality?: string
  addressRegion?: string
  postalCode?: string
}

type SchemaOffer = { price?: string | number; priceCurrency?: string; url?: string }

export type SchemaEvent = {
  '@type'?: string | string[]
  name?: string
  description?: string
  startDate?: string
  endDate?: string
  url?: string
  location?: { name?: string; address?: SchemaAddress | string } | { name?: string; address?: SchemaAddress | string }[]
  offers?: SchemaOffer | SchemaOffer[]
}

export type JsonLdConfig = {
  source: EventSource
  sourceDisplayName: string
  listingUrl: string                 // page carrying the JSON-LD event array
  minDelayMs?: number
  admissionFor?: (ev: SchemaEvent) => EventAdmissionType | null
  fixedVenue?: FixedVenue            // when set, per-event location is ignored
  // When set, the event is pre-categorized here (curated venue) and the
  // processor skips the rate-limited LLM via the preClassified fast-path.
  category?: (ev: SchemaEvent) => EventCategory
}

function typeIsEvent(t: string | string[] | undefined): boolean {
  const types = Array.isArray(t) ? t : t ? [t] : []
  return types.some((x) => typeof x === 'string' && x.endsWith('Event'))
}

// Pull every JSON-LD Event object out of a page, tolerating single objects,
// arrays, and @graph wrappers.
export function extractJsonLdEvents(html: string): SchemaEvent[] {
  const out: SchemaEvent[] = []
  const re = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    let parsed: unknown
    try {
      parsed = JSON.parse(m[1].trim())
    } catch {
      continue
    }
    const roots = Array.isArray(parsed) ? parsed : [parsed]
    for (const root of roots) {
      if (!root || typeof root !== 'object') continue
      const graph = (root as { '@graph'?: unknown })['@graph']
      const nodes = Array.isArray(graph) ? graph : [root]
      for (const node of nodes) {
        if (node && typeof node === 'object' && typeIsEvent((node as SchemaEvent)['@type'])) {
          out.push(node as SchemaEvent)
        }
      }
    }
  }
  return out
}

function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null
  return s.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim() || null
}

function firstLocation(loc: SchemaEvent['location']): { name?: string; address?: SchemaAddress | string } | null {
  if (!loc) return null
  return Array.isArray(loc) ? loc[0] ?? null : loc
}

function addressString(address: SchemaAddress | string | undefined): string | null {
  if (!address) return null
  if (typeof address === 'string') return address
  const parts = [
    address.streetAddress,
    address.addressLocality,
    address.addressRegion && address.postalCode
      ? `${address.addressRegion} ${address.postalCode}`
      : address.addressRegion ?? address.postalCode,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

type ResolvedVenue = {
  venue_name: string
  street_address: string | null
  borough: string | null
  latitude: number | null
  longitude: number | null
}

function resolveVenue(ev: SchemaEvent, cfg: JsonLdConfig): ResolvedVenue {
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
  const loc = firstLocation(ev.location)
  const address = addressString(loc?.address)
  return {
    venue_name: loc?.name || cfg.sourceDisplayName,
    street_address: address,
    borough: null,
    latitude: null,   // no coords in JSON-LD → processor forward-geocodes
    longitude: null,
  }
}

function slugFromUrl(url: string | undefined, fallback: string): string {
  if (!url) return fallback
  try {
    const path = new URL(url).pathname.replace(/\/+$/, '')
    return path.split('/').pop() || fallback
  } catch {
    return fallback
  }
}

export async function fetchJsonLdEvents(cfg: JsonLdConfig, opts: FetchOptions): Promise<Candidate[]> {
  const html = await fetchHtml(cfg.listingUrl, { minDelayMs: cfg.minDelayMs })
  const events = extractJsonLdEvents(html)
  if (events.length === 0) return []

  const testCap = opts.maxPages === 1 ? (opts.pageSize ?? 5) : Infinity

  const out: ClassifyCandidate[] = []
  for (const ev of events) {
    if (out.length >= testCap) break
    if (!ev.name || !ev.startDate) continue
    const start = new Date(ev.startDate)
    if (Number.isNaN(start.getTime())) continue
    if (start < opts.windowStart || start > opts.windowEnd) continue

    const externalId = `${cfg.source}:${slugFromUrl(ev.url, `${start.getTime()}`)}`
    if (opts.seenExternalIds.has(externalId)) continue

    const venue = resolveVenue(ev, cfg)
    // Need either coordinates (fixedVenue) or an address to forward-geocode.
    if (venue.latitude === null && !venue.street_address) continue

    const event: NormalizedEvent = {
      source: cfg.source,
      external_id: externalId,
      title: stripHtml(ev.name) ?? ev.name,
      description: stripHtml(ev.description ?? null),
      date: start.toISOString(),
      venue_name: venue.venue_name,
      street_address: venue.street_address,
      borough: venue.borough,
      latitude: venue.latitude,
      longitude: venue.longitude,
      neighborhood: null,
      admission_type: cfg.admissionFor?.(ev) ?? null,
      external_url: ev.url ?? cfg.listingUrl,
      event_type: Array.isArray(ev['@type']) ? ev['@type'].join(', ') : ev['@type'] ?? null,
      audience: null,
      source_display_name: cfg.sourceDisplayName,
    }
    const candidate: ClassifyCandidate = { kind: 'classify', source: cfg.source, external_id: externalId, event }
    if (cfg.category) candidate.preClassified = { category: cfg.category(ev) }
    out.push(candidate)
  }
  return out
}
