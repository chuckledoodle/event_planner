// House of Yes adapter. calendar.houseofyes.org is an app-router Next.js app
// (RSC-streamed) whose listing HTML is not cleanly parseable, but each event's
// /e/{id} detail page embeds a clean schema.org MusicEvent as JSON-LD. So we
// scrape the calendar only for /e/{id} links, then fetch each detail page and
// reuse extractJsonLdEvents(). The detail ids are opaque (no date), so we
// fetch a capped batch of unseen ids each run and window-filter after parsing;
// dedup via seenExternalIds churns through the rest on later runs.
//
// robots.txt allows / but disallows /api/ — we only touch / and /e/*, so
// fetchHtml's robots gate passes.

import type { EventAdmissionType } from '../../_shared/types.ts'
import { classifyEvent, type EventCategory } from '../../_shared/event-categories.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import { fetchHtml } from '../fetch-html.ts'
import { extractJsonLdEvents, type SchemaEvent } from '../jsonld.ts'

const ORIGIN = 'https://calendar.houseofyes.org'
// 2 Wyckoff Ave, Bushwick. Coords pin the map; neighborhood filled by processor.
const VENUE = { name: 'House of Yes', street_address: '2 Wyckoff Avenue, Brooklyn, NY 11237', borough: 'Brooklyn', lat: 40.706751, lng: -73.923605 }
const HOY_MIN_DELAY_MS = 2_000
// ~2s/detail fetch → 20 ≈ 40s, safely under the wall-clock budget.
const MAX_DETAIL_FETCHES = 20

function collectEventIds(html: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const re = /href="\/e\/([A-Za-z0-9]+)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    if (seen.has(m[1])) continue
    seen.add(m[1])
    out.push(m[1])
  }
  return out
}

function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null
  return s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() || null
}

// House of Yes is a nightclub/party venue; keyword-classify the title but fall
// back to nightlife (its default programming) rather than the community bucket.
function category(ev: SchemaEvent): EventCategory {
  const c = classifyEvent({ title: ev.name ?? '', venueName: VENUE.name, source: 'house_of_yes' })
  return c === 'community' ? 'nightlife' : c
}

function admission(ev: SchemaEvent): EventAdmissionType | null {
  return ev.offers ? 'ticket_paid' : null
}

export async function fetchHouseOfYesEvents(opts: FetchOptions): Promise<Candidate[]> {
  let listing: string
  try {
    listing = await fetchHtml(`${ORIGIN}/`, { minDelayMs: HOY_MIN_DELAY_MS })
  } catch (err) {
    opts.errorSink?.push(`house_of_yes listing: ${err instanceof Error ? err.message : String(err)}`)
    return []
  }

  const ids = collectEventIds(listing).filter((id) => !opts.seenExternalIds.has(`house_of_yes:${id}`))
  const budget = opts.maxPages === 1 ? Math.min(ids.length, opts.pageSize ?? 3) : MAX_DETAIL_FETCHES

  const out: ClassifyCandidate[] = []
  for (const id of ids.slice(0, budget)) {
    const externalId = `house_of_yes:${id}`
    const detailUrl = `${ORIGIN}/e/${id}`
    let html: string
    try {
      html = await fetchHtml(detailUrl, { minDelayMs: HOY_MIN_DELAY_MS })
    } catch (err) {
      opts.errorSink?.push(`house_of_yes ${id}: ${err instanceof Error ? err.message : String(err)}`)
      continue
    }
    const ev = extractJsonLdEvents(html)[0]
    if (!ev?.name || !ev.startDate) continue
    const start = new Date(ev.startDate)
    if (Number.isNaN(start.getTime())) continue
    if (start < opts.windowStart || start > opts.windowEnd) continue

    const event: NormalizedEvent = {
      source: 'house_of_yes',
      external_id: externalId,
      title: stripHtml(ev.name) ?? ev.name,
      description: stripHtml(ev.description ?? null),
      date: start.toISOString(),
      venue_name: VENUE.name,
      street_address: VENUE.street_address,
      borough: VENUE.borough,
      latitude: VENUE.lat,
      longitude: VENUE.lng,
      neighborhood: null,
      admission_type: admission(ev),
      external_url: ev.url ?? detailUrl,
      event_type: Array.isArray(ev['@type']) ? ev['@type'].join(', ') : ev['@type'] ?? null,
      audience: null,
      source_display_name: VENUE.name,
    }
    out.push({ kind: 'classify', source: 'house_of_yes', external_id: externalId, event, preClassified: { category: category(ev) } })
  }
  return out
}
