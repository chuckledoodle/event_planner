// Screen Slate adapter — Drupal JSON:API at screenslate.com/jsonapi, the same
// data shape as NYPL. Screen Slate curates NYC repertory / independent film
// screenings across ~50 cinemas, so this one source populates the film category
// across many venues.
//
// Model: node--screening → field_showtimes (paragraph--showtime, field_time is
// the datetime) → field_venue (node--venue with field_address + field_city).
// We fetch venue metadata once, geocode each referenced NYC venue lazily (only
// venues that actually have upcoming screenings), and expand every in-window
// showtime into a ClassifyCandidate. Every screening is category 'film', so we
// use the preClassified fast-path and skip the LLM.

import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import { forwardGeocode } from '../../_shared/neighborhoods.ts'

const JSONAPI_BASE = 'https://www.screenslate.com/jsonapi'
const USER_AGENT = 'EventPlannerBot/1.0 (+contact via app)'
const DEFAULT_PAGE_SIZE = 50
const MAX_PAGES = 15
const NYC_CITY = 'New York'
// Rep cinema is announced close-in and would otherwise dwarf every other
// category; cap Screen Slate to 14 days so the film shelf stays proportionate.
const WINDOW_CAP_DAYS = 14

// "2026-09-15T21:15:00-04:00" → "9:15 PM" (field_time is already NY-local).
function formatTime12(iso: string): string {
  const m = iso.match(/T(\d{2}):(\d{2})/)
  if (!m) return ''
  let h = Number(m[1])
  const min = m[2]
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12
  if (h === 0) h = 12
  return min === '00' ? `${h} ${ampm}` : `${h}:${min} ${ampm}`
}

// ---------- JSON:API plumbing ---------- //

type Ref = { type: string; id: string }
type RelData = { data: Ref | Ref[] | null } | undefined
type JsonApiNode = { id: string; type: string; attributes: Record<string, unknown>; relationships?: Record<string, RelData> }
type JsonApiResponse = { data: JsonApiNode[]; included?: JsonApiNode[]; links?: { next?: { href: string } } }

async function jsonApiGet(url: string): Promise<JsonApiResponse> {
  const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json', 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new Error(`Screen Slate JSON:API ${res.status} — ${url}`)
  return res.json() as Promise<JsonApiResponse>
}

function firstRef(rel: RelData): Ref | null {
  const d = rel?.data
  if (!d) return null
  return Array.isArray(d) ? d[0] ?? null : d
}

function allRefs(rel: RelData): Ref[] {
  const d = rel?.data
  if (!d) return []
  return Array.isArray(d) ? d : [d]
}

function stripHtml(s: unknown): string | null {
  if (typeof s !== 'string' || !s) return null
  return s.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ').trim() || null
}

// ---------- venue metadata (city + address, no geocode yet) ---------- //

type VenueMeta = { title: string; address: string; city: string | null; neighborhood: string | null }

async function fetchVenueMeta(): Promise<Map<string, VenueMeta>> {
  const map = new Map<string, VenueMeta>()
  let url: string | null = `${JSONAPI_BASE}/node/venue?include=field_city,field_neighborhood&page%5Blimit%5D=50`
  while (url) {
    const page: JsonApiResponse = await jsonApiGet(url)
    const taxName = new Map<string, string>()
    for (const inc of page.included ?? []) {
      if (inc.type.startsWith('taxonomy_term--')) taxName.set(inc.id, String(inc.attributes.name ?? ''))
    }
    for (const v of page.data) {
      const cityRef = firstRef(v.relationships?.field_city)
      const nbhdRef = firstRef(v.relationships?.field_neighborhood)
      map.set(v.id, {
        title: String(v.attributes.title ?? ''),
        address: String(v.attributes.field_address ?? ''),
        city: cityRef ? taxName.get(cityRef.id) ?? null : null,
        neighborhood: nbhdRef ? taxName.get(nbhdRef.id) ?? null : null,
      })
    }
    url = page.links?.next?.href ?? null
  }
  return map
}

// ---------- adapter entry ---------- //

type ResolvedVenue = {
  name: string
  address: string
  latitude: number
  longitude: number
  neighborhood: string
  borough: string | null
}

export async function fetchScreenSlateEvents(opts: FetchOptions): Promise<Candidate[]> {
  const venueMeta = await fetchVenueMeta()
  const geoCache = new Map<string, ResolvedVenue | null>()

  const capEnd = new Date(opts.windowStart.getTime() + WINDOW_CAP_DAYS * 86_400_000)
  const windowEnd = capEnd < opts.windowEnd ? capEnd : opts.windowEnd
  const pageSize = opts.pageSize ?? DEFAULT_PAGE_SIZE
  const maxPages = opts.maxPages ?? MAX_PAGES

  // Resolve (and geocode-once) a venue by id; null when non-NYC / no address /
  // geocode fails.
  async function resolveVenue(id: string): Promise<ResolvedVenue | null> {
    if (geoCache.has(id)) return geoCache.get(id)!
    const meta = venueMeta.get(id)
    let resolved: ResolvedVenue | null = null
    if (meta && meta.city === NYC_CITY && meta.address) {
      try {
        const geo = await forwardGeocode(meta.address)
        if (geo && geo.neighborhood) {
          resolved = {
            name: meta.title,
            address: meta.address,
            latitude: geo.lat,
            longitude: geo.lng,
            neighborhood: geo.neighborhood ?? meta.neighborhood ?? '',
            borough: geo.borough ?? null,
          }
        }
      } catch (err) {
        opts.errorSink?.push(`screen_slate venue ${meta.title}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    geoCache.set(id, resolved)
    return resolved
  }

  const out: ClassifyCandidate[] = []
  let url: string | null =
    `${JSONAPI_BASE}/node/screening?include=field_showtimes,field_venue&sort=-created&page%5Blimit%5D=${pageSize}`
  let pages = 0

  while (url && pages < maxPages) {
    const page: JsonApiResponse = await jsonApiGet(url)
    pages++
    const showtimeById = new Map<string, JsonApiNode>()
    for (const inc of page.included ?? []) {
      if (inc.type === 'paragraph--showtime') showtimeById.set(inc.id, inc)
    }

    for (const s of page.data) {
      const venueRef = firstRef(s.relationships?.field_venue)
      if (!venueRef) continue
      const venue = await resolveVenue(venueRef.id)
      if (!venue) continue

      const nid = s.attributes.drupal_internal__nid as number
      const title = String(s.attributes.title ?? '').trim()
      if (!title) continue
      const fieldUrl = s.attributes.field_url as { uri?: string } | null
      const externalUrl = fieldUrl?.uri ?? `https://www.screenslate.com/node/${nid}`
      const body = s.attributes.body as { processed?: string; value?: string } | null
      const description = stripHtml(body?.processed ?? body?.value ?? null)

      // Collect this screening's in-window showtimes, grouped by NY-local day
      // (field_time is already NY-local, so the date prefix is the local day).
      const byDay = new Map<string, { iso: string; t: Date }[]>()
      for (const ref of allRefs(s.relationships?.field_showtimes)) {
        const st = showtimeById.get(ref.id)
        const time = st?.attributes.field_time as string | undefined
        if (!time) continue
        const t = new Date(time)
        if (Number.isNaN(t.getTime())) continue
        if (t < opts.windowStart || t > windowEnd) continue
        const day = time.slice(0, 10)
        const arr = byDay.get(day) ?? []
        arr.push({ iso: time, t })
        byDay.set(day, arr)
      }

      // One event per film·venue·day: the earliest showtime is the event time;
      // any other same-day showtimes are noted in the description. Avoids
      // triplicate cards for films that screen several times a day.
      for (const [day, times] of byDay) {
        times.sort((a, b) => a.t.getTime() - b.t.getTime())
        const externalId = `screen_slate:${nid}:${day}`
        if (opts.seenExternalIds.has(externalId)) continue

        const showtimeNote = times.length > 1
          ? `Showtimes: ${times.map((x) => formatTime12(x.iso)).join(', ')}.`
          : null
        const fullDescription = [description, showtimeNote].filter(Boolean).join(' ') || null

        const event: NormalizedEvent = {
          source: 'screen_slate',
          external_id: externalId,
          title,
          description: fullDescription,
          date: times[0].t.toISOString(),
          venue_name: venue.name,
          street_address: venue.address,
          borough: venue.borough,
          latitude: venue.latitude,
          longitude: venue.longitude,
          neighborhood: venue.neighborhood,
          // Repertory screenings are effectively always ticketed; surfaces the
          // "Get tickets" CTA linking to the venue (field_url).
          admission_type: 'ticket_paid',
          external_url: externalUrl,
          event_type: 'Film screening',
          audience: null,
          source_display_name: 'Screen Slate',
        }
        out.push({ kind: 'classify', source: 'screen_slate', external_id: externalId, event, preClassified: { category: 'film' } })
      }
    }
    url = page.links?.next?.href ?? null
  }
  return out
}
