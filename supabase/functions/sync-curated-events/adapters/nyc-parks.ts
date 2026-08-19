// NYC Parks adapter (nycgovparks.org). Two listing pages, each server-rendered
// with schema.org microdata inline — so one fetch per listing yields every
// event with title, park, full street address, borough and startDate; no
// per-event detail fetches.
//
//   /events/volunteer  → forced to the 'volunteer' category
//   /events/mustsee    → curated "must-see" events, classified normally
//
// Both use the preClassified fast-path (deterministic category, no LLM).
// Coordinates come from the processor forward-geocoding the street address.
// These are NYC-gov public events; the processor dedups them against same-day
// nyc_gov events.

import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import type { EventCategory } from '../../_shared/event-categories.ts'
import { classifyEvent, isKidFamilyEvent } from '../../_shared/event-categories.ts'
import { fetchHtml } from '../fetch-html.ts'

const BASE = 'https://www.nycgovparks.org'
const NYC_PARKS_MIN_DELAY_MS = 2_000

const LISTINGS: { path: string; volunteer: boolean }[] = [
  { path: '/events/volunteer', volunteer: true },
  { path: '/events/mustsee', volunteer: false },
]

function decode(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/\s+/g, ' ')
    .trim()
}

type ParkRow = {
  url: string
  title: string
  venue: string
  address: string | null
  borough: string | null
  startIso: string
}

// Split the listing on each event-title <h3>, then pull the microdata fields
// out of that event's chunk (up to the next title).
function parseListing(html: string): ParkRow[] {
  const titleRe = /<h3[^>]*class="event-title"[^>]*>\s*<a href="(\/events\/20\d\d\/\d\d\/\d\d\/[^"]+)">([\s\S]*?)<\/a>/g
  const anchors: { idx: number; url: string; title: string }[] = []
  let m: RegExpExecArray | null
  while ((m = titleRe.exec(html))) anchors.push({ idx: m.index, url: m[1], title: decode(m[2]) })

  const out: ParkRow[] = []
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]
    const end = i + 1 < anchors.length ? anchors[i + 1].idx : Math.min(a.idx + 1600, html.length)
    const chunk = html.slice(a.idx, end)
    const startIso = /<meta itemprop="startDate" content="([^"]+)"/.exec(chunk)?.[1]
    if (!startIso || !a.title) continue
    const venue = /<span itemprop="name">([\s\S]*?)<\/span>/.exec(chunk)?.[1] ?? ''
    const address = /<meta itemprop="streetAddress" content="([^"]*)"/.exec(chunk)?.[1] ?? null
    const borough = /<span itemprop="addressLocality">([\s\S]*?)<\/span>/.exec(chunk)?.[1] ?? null
    out.push({
      url: a.url,
      title: a.title,
      venue: decode(venue),
      address: address ? decode(address) : null,
      borough: borough ? decode(borough) : null,
      startIso,
    })
  }
  return out
}

export async function fetchNycParksEvents(opts: FetchOptions): Promise<Candidate[]> {
  const testCap = opts.maxPages === 1 ? (opts.pageSize ?? 5) : Infinity
  const out: ClassifyCandidate[] = []
  const seenThisRun = new Set<string>()   // volunteer listing wins over must-see

  for (const listing of LISTINGS) {
    let html: string
    try {
      html = await fetchHtml(BASE + listing.path, { minDelayMs: NYC_PARKS_MIN_DELAY_MS })
    } catch (err) {
      opts.errorSink?.push(`nyc_parks ${listing.path}: ${err instanceof Error ? err.message : String(err)}`)
      continue
    }

    for (const row of parseListing(html)) {
      if (out.length >= testCap) return out
      // Kids/family out of scope (matches the ingest-wide rule).
      if (isKidFamilyEvent(`${row.title} ${row.venue}`)) continue
      // Physical events only — drop virtual/online.
      if (/\b(virtual|online|webinar|zoom)\b/i.test(`${row.title} ${row.venue}`)) continue
      const start = new Date(row.startIso)
      if (Number.isNaN(start.getTime())) continue
      if (start < opts.windowStart || start > opts.windowEnd) continue

      const path = row.url.replace(/^\//, '')          // events/2026/08/19/slug
      const externalId = `nyc_parks:${path}`
      if (seenThisRun.has(externalId) || opts.seenExternalIds.has(externalId)) continue
      seenThisRun.add(externalId)

      const category: EventCategory = listing.volunteer
        ? 'volunteer'
        : classifyEvent({ title: row.title, venueName: row.venue, source: 'nyc_parks' })

      const event: NormalizedEvent = {
        source: 'nyc_parks',
        external_id: externalId,
        title: row.title,
        description: null,
        date: start.toISOString(),
        venue_name: row.venue || 'NYC Parks',
        street_address: row.address,
        borough: row.borough,
        latitude: null,           // processor forward-geocodes the address
        longitude: null,
        neighborhood: null,
        admission_type: 'walk_in', // Parks events are free
        external_url: BASE + row.url,
        event_type: listing.volunteer ? 'Volunteer' : 'Must-see',
        audience: null,
        source_display_name: 'NYC Parks',
      }
      out.push({ kind: 'classify', source: 'nyc_parks', external_id: externalId, event, preClassified: { category } })
    }
  }
  return out
}
