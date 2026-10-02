// NYPL adapter — fetches events from the Drupal JSON:API at drupal.nypl.org.
//
// Data model recap:
//   node--event                                          (the event)
//     .field_erm_dates → date--event[]                   (one per occurrence)
//     .field_erm_event_location → paragraph--event_location[]
//                                   .field_erm_event_location → node--library
//                                   .field_ts_external_location (text, off-site events)
//     .field_erm_event_type → taxonomy_term--event_type
//     .field_erm_audience_interest → taxonomy_term--audience_by_interest
//     .field_lts_target_age (scalar: 'kids' | 'teens' | 'adults' | …)
//
// Strategy: preload the 92 libraries once, then paginate events sorted by
// -created (newest first) with a JSON:API filter on future occurrence dates.
// For each event, expand its date children to per-occurrence rows in the
// requested window and drop kids/teen programming before returning.
//
// Chunked (2026-10-02): one invocation fetches PAGES_PER_RUN pages starting
// at page[offset] = chunk * PAGES_PER_RUN * pageSize, then reports hasMore
// through opts.pagination; the runner queues the next chunk as a separate
// request. A single request walking all 20 pages (650 candidates) hit the
// 150s idle timeout on the 2026-10-02 prod pass.

import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'

const JSONAPI_BASE = 'https://drupal.nypl.org/jsonapi'
const DEFAULT_PAGE_SIZE = 50
const MAX_PAGES = 20                              // hard safety cap, across all chunks
const PAGES_PER_RUN = 4                           // pages per invocation (~200 events)
const USER_AGENT = 'EventPlannerBot/1.0 (+contact via app)'

// Deterministic pre-LLM drops keyed on NYPL's own taxonomies. Titles and
// event_type slugs that are near-certain kids/teens or admin content and
// aren't worth an LLM call.
const EVENT_TYPE_SKIP = new Set([
  'storytime', 'story time', 'baby time', 'toddler time',
  'homework help', 'esol class', 'esl class', 'computer basics',
  'job search', 'resume help', 'résumé help',
  'notary', 'tax help',
])

const AUDIENCE_KIDS = new Set(['children', 'kids', 'infants', 'toddlers', 'tweens', 'teens'])
const AUDIENCE_ADULT = new Set(['adults', 'seniors', 'college prep', 'all ages'])

// ---------- JSON:API shapes (only what we read) ---------- //

type JsonApiRelRef = { type: string; id: string } | null
type JsonApiRelData = { data: JsonApiRelRef | JsonApiRelRef[] }

type NyplLibrary = {
  id: string
  type: string
  attributes: {
    title: string
    field_as_address: {
      address_line1?: string
      locality?: string
      administrative_area?: string
      postal_code?: string
    } | null
    field_geos_coordinates: { lat: number; lng: number } | null
  }
}

type NyplDateEvent = {
  id: string
  type: string
  attributes: {
    field_event_date: {
      value: string        // ISO UTC
      end_value: string | null
    } | null
    field_ts_date_status?: string | null   // e.g. 'canceled'
  }
}

type NyplParagraphLocation = {
  id: string
  type: string
  attributes: {
    field_ts_external_location?: string | null
    field_bool_both_locations?: boolean
  }
  relationships: {
    field_erm_event_location?: JsonApiRelData
  }
}

type NyplTaxonomyTerm = {
  id: string
  type: string
  attributes: { name: string }
}

type NyplEvent = {
  id: string
  attributes: {
    drupal_internal__nid: number
    title: string
    body: { processed?: string; value?: string } | null
    path: { alias?: string } | null
    field_lts_target_age: string | null
    field_registration: unknown           // presence-only signal
    field_lt_event_format: string | null  // 'in_person' | 'virtual' | 'hybrid'
  }
  relationships: {
    field_erm_dates?: JsonApiRelData
    field_erm_event_location?: JsonApiRelData
    field_erm_event_type?: JsonApiRelData
    field_erm_audience_interest?: JsonApiRelData
  }
}

type JsonApiResponse<T> = {
  data: T[]
  included?: Array<NyplDateEvent | NyplParagraphLocation | NyplTaxonomyTerm | NyplLibrary>
  links?: { next?: { href: string } }
}

// ---------- helpers ---------- //

function stripHtml(html: string | null | undefined): string | null {
  if (!html) return null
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
    .trim() || null
}

function formatAddress(a: NyplLibrary['attributes']['field_as_address']): string | null {
  if (!a) return null
  const parts = [a.address_line1, a.locality, a.administrative_area && a.postal_code
    ? `${a.administrative_area} ${a.postal_code}`
    : a.administrative_area ?? a.postal_code].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

async function jsonApiGet<T>(url: string, signal?: AbortSignal): Promise<JsonApiResponse<T>> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.api+json',
      'User-Agent': USER_AGENT,
    },
    signal,
  })
  if (!res.ok) throw new Error(`NYPL JSON:API ${res.status} — ${url}`)
  return res.json() as Promise<JsonApiResponse<T>>
}

// ---------- library preload ---------- //

type ResolvedLocation = {
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  borough: string | null
  neighborhood: string | null
}

export type NyplLibraryLookup = Map<string, ResolvedLocation>

export async function fetchLibraryLookup(): Promise<NyplLibraryLookup> {
  const map: NyplLibraryLookup = new Map()
  let url: string | null = `${JSONAPI_BASE}/node/library?page%5Blimit%5D=100`
  while (url) {
    const page: JsonApiResponse<NyplLibrary> = await jsonApiGet<NyplLibrary>(url)
    for (const lib of page.data) {
      const coords = lib.attributes.field_geos_coordinates
      const lat = coords?.lat ?? null
      const lng = coords?.lng ?? null
      map.set(lib.id, {
        name: lib.attributes.title,
        address: formatAddress(lib.attributes.field_as_address),
        lat,
        lng,
        // Postal locality is authoritative for NYPL branches (it maps
        // reliably to borough); neighborhood is left null here and filled
        // by the runner's reverse-geocode pass, which dedupes by coord so
        // repeated events at the same branch cost one Mapbox call each.
        borough: boroughFromLocality(lib.attributes.field_as_address?.locality),
        neighborhood: null,
      })
    }
    url = page.links?.next?.href ?? null
  }
  return map
}

// USPS delivery cities → NYC borough names. 'New York' is the postal city
// name for all of Manhattan and doesn't equal a borough anywhere else.
function boroughFromLocality(locality: string | null | undefined): string | null {
  if (!locality) return null
  const norm = locality.trim()
  if (norm === 'New York') return 'Manhattan'
  if (norm === 'Brooklyn' || norm === 'Queens' || norm === 'Bronx' || norm === 'Staten Island') return norm
  return null
}

// ---------- adapter entry ---------- //

export async function fetchNyplEvents(opts: FetchOptions): Promise<Candidate[]> {
  const libraries = await fetchLibraryLookup()

  const pageSize = opts.pageSize ?? DEFAULT_PAGE_SIZE
  const filterFrom = opts.windowStart.toISOString().slice(0, 10) // YYYY-MM-DD
  const params = new URLSearchParams()
  params.set('filter[d][condition][path]', 'field_erm_dates.field_event_date.value')
  params.set('filter[d][condition][operator]', '>=')
  params.set('filter[d][condition][value]', filterFrom)
  params.set('sort', '-created')
  params.set('page[limit]', String(pageSize))
  params.set('include', [
    'field_erm_dates',
    'field_erm_event_location',
    'field_erm_event_type',
    'field_erm_audience_interest',
  ].join(','))

  // opts.maxPages (?test=true) caps this invocation; otherwise one chunk.
  const chunk = opts.pagination?.page ?? 0
  const pagesThisRun = opts.maxPages ?? PAGES_PER_RUN
  const firstPage = chunk * PAGES_PER_RUN
  const pagesLeftInCap = Math.max(0, MAX_PAGES - firstPage)
  const maxPages = Math.min(pagesThisRun, pagesLeftInCap)
  if (firstPage * pageSize > 0) params.set('page[offset]', String(firstPage * pageSize))

  const out: NormalizedEvent[] = []
  let url: string | null = maxPages > 0 ? `${JSONAPI_BASE}/node/event?${params.toString()}` : null
  let pageCount = 0

  while (url && pageCount < maxPages) {
    const page = await jsonApiGet<NyplEvent>(url)
    pageCount++

    // Index the page's included entities by id for O(1) lookup during expansion.
    const dateById = new Map<string, NyplDateEvent>()
    const paragraphById = new Map<string, NyplParagraphLocation>()
    const taxonomyById = new Map<string, NyplTaxonomyTerm>()
    for (const inc of page.included ?? []) {
      if (inc.type === 'date--event') dateById.set(inc.id, inc as NyplDateEvent)
      else if (inc.type === 'paragraph--event_location') paragraphById.set(inc.id, inc as NyplParagraphLocation)
      else if (inc.type.startsWith('taxonomy_term--')) taxonomyById.set(inc.id, inc as NyplTaxonomyTerm)
    }

    for (const ev of page.data) {
      const normalizedForEvent = expandEvent(ev, {
        libraries,
        dateById,
        paragraphById,
        taxonomyById,
        windowStart: opts.windowStart,
        windowEnd: opts.windowEnd,
        seenExternalIds: opts.seenExternalIds,
      })
      out.push(...normalizedForEvent)
    }

    url = page.links?.next?.href ?? null
  }

  // More pages at the source, and the cap allows another chunk.
  if (opts.pagination && url && pageCount === maxPages && firstPage + pageCount < MAX_PAGES) {
    opts.pagination.hasMore = true
  }

  return out.map<ClassifyCandidate>((event) => ({
    kind: 'classify',
    source: event.source,
    external_id: event.external_id,
    event,
  }))
}

// ---------- per-event expansion ---------- //

type ExpandCtx = {
  libraries: NyplLibraryLookup
  dateById: Map<string, NyplDateEvent>
  paragraphById: Map<string, NyplParagraphLocation>
  taxonomyById: Map<string, NyplTaxonomyTerm>
  windowStart: Date
  windowEnd: Date
  seenExternalIds: Set<string>
}

function expandEvent(ev: NyplEvent, ctx: ExpandCtx): NormalizedEvent[] {
  // Age gate — cheapest drop, no need to look at anything else.
  if (ev.attributes.field_lts_target_age === 'kids' || ev.attributes.field_lts_target_age === 'teens') {
    return []
  }

  // In-person only. Virtual events don't fit the "bring a friend to a physical
  // place" model. Hybrid is dropped too — even when it has a real in-person
  // venue, the source data doesn't distinguish reliably, and the platform's
  // rule is one row = one geocodable place.
  if (ev.attributes.field_lt_event_format !== 'in_person') return []

  const eventTypeName = resolveTaxonomyName(ev.relationships.field_erm_event_type, ctx.taxonomyById)
  if (eventTypeName && EVENT_TYPE_SKIP.has(eventTypeName.toLowerCase())) return []

  const audienceNames = resolveAllTaxonomyNames(ev.relationships.field_erm_audience_interest, ctx.taxonomyById)
  if (isChildOrTeenOnly(audienceNames)) return []

  const location = resolveLocation(ev.relationships.field_erm_event_location, ctx.paragraphById, ctx.libraries)
  // No venue at all → skip; we can't pin it on the map.
  if (!location) return []

  const admission = ev.attributes.field_registration ? 'reserve' : 'walk_in'
  const description = stripHtml(ev.attributes.body?.processed ?? ev.attributes.body?.value ?? null)
  const nid = ev.attributes.drupal_internal__nid
  const externalUrl = ev.attributes.path?.alias
    ? `https://www.nypl.org${ev.attributes.path.alias}`
    : `https://www.nypl.org/events/programs/${nid}`

  const occurrences = expandOccurrences(ev.relationships.field_erm_dates, ctx)

  const out: NormalizedEvent[] = []
  for (const occ of occurrences) {
    const externalId = `nypl:${nid}:${occ.date}`
    if (ctx.seenExternalIds.has(externalId)) continue
    out.push({
      source: 'nypl',
      external_id: externalId,
      title: ev.attributes.title,
      description,
      date: occ.startsAtUtc,
      venue_name: location.name,
      street_address: location.address,
      borough: location.borough,
      latitude: location.lat,
      longitude: location.lng,
      neighborhood: location.neighborhood,
      admission_type: admission,
      external_url: externalUrl,
      // Metadata for the LLM classifier
      event_type: eventTypeName,
      audience: audienceNames.join(', ') || null,
      source_display_name: 'NYPL',
    })
  }
  return out
}

function resolveTaxonomyName(
  rel: JsonApiRelData | undefined,
  taxonomyById: Map<string, NyplTaxonomyTerm>,
): string | null {
  const first = firstRef(rel)
  return first ? taxonomyById.get(first.id)?.attributes.name ?? null : null
}

function resolveAllTaxonomyNames(
  rel: JsonApiRelData | undefined,
  taxonomyById: Map<string, NyplTaxonomyTerm>,
): string[] {
  const refs = allRefs(rel)
  const out: string[] = []
  for (const ref of refs) {
    const name = taxonomyById.get(ref.id)?.attributes.name
    if (name) out.push(name)
  }
  return out
}

function isChildOrTeenOnly(audienceNames: string[]): boolean {
  if (audienceNames.length === 0) return false
  const lc = audienceNames.map((n) => n.toLowerCase())
  const anyKid = lc.some((n) => AUDIENCE_KIDS.has(n))
  const anyAdult = lc.some((n) => AUDIENCE_ADULT.has(n))
  return anyKid && !anyAdult
}

function resolveLocation(
  rel: JsonApiRelData | undefined,
  paragraphById: Map<string, NyplParagraphLocation>,
  libraries: NyplLibraryLookup,
): ResolvedLocation | null {
  for (const ref of allRefs(rel)) {
    const paragraph = paragraphById.get(ref.id)
    if (!paragraph) continue

    // Preferred: linked to a NYPL branch — we have full address + coords.
    const branchRef = firstRef(paragraph.relationships.field_erm_event_location)
    if (branchRef) {
      const branch = libraries.get(branchRef.id)
      if (branch) return branch
    }

    // Fallback: external location string. No geocoder in this pass — return
    // the text as venue_name so the runner can attempt geocoding. Coordinates
    // stay null; the runner drops events it can't pin.
    const external = paragraph.attributes.field_ts_external_location?.trim()
    if (external) {
      return {
        name: external,
        address: external,
        lat: null,
        lng: null,
        borough: null,
        neighborhood: null,
      }
    }
  }
  return null
}

type Occurrence = { date: string; startsAtUtc: string }

function expandOccurrences(rel: JsonApiRelData | undefined, ctx: ExpandCtx): Occurrence[] {
  const out: Occurrence[] = []
  for (const ref of allRefs(rel)) {
    const de = ctx.dateById.get(ref.id)
    if (!de) continue
    if (de.attributes.field_ts_date_status === 'canceled') continue
    const iso = de.attributes.field_event_date?.value
    if (!iso) continue
    const t = new Date(iso)
    if (Number.isNaN(t.getTime())) continue
    if (t < ctx.windowStart || t > ctx.windowEnd) continue
    out.push({
      date: iso.slice(0, 10),
      startsAtUtc: t.toISOString(),
    })
  }
  return out
}

function firstRef(rel: JsonApiRelData | undefined): { type: string; id: string } | null {
  const d = rel?.data
  if (!d) return null
  if (Array.isArray(d)) return d[0] ?? null
  return d
}

function allRefs(rel: JsonApiRelData | undefined): { type: string; id: string }[] {
  const d = rel?.data
  if (!d) return []
  if (Array.isArray(d)) return d.filter((x): x is { type: string; id: string } => !!x)
  return [d]
}
