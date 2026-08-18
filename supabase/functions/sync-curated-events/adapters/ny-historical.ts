// New York Historical adapter. Their site is Next.js on top of Prismic;
// the Prismic public API at nyhs-prod.cdn.prismic.io exposes the "program"
// document type unauthenticated.
//
// Volume is modest (a handful per week) so a simple ascending-date query
// with client-side window filtering is enough — no need for the newest-first
// watermarking pattern NYPL uses.

import type { EventAdmissionType } from '../../_shared/types.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import { forwardGeocode } from '../../_shared/neighborhoods.ts'
import { NEW_YORK_HISTORICAL } from '../venues/single-venue.ts'

const PRISMIC_ROOT = 'https://nyhs-prod.cdn.prismic.io/api/v2'
const PER_PAGE = 50
const DEFAULT_MAX_PAGES = 5   // 250 programs max — plenty for a 60-day window

// Prismic RichText block; only .text is needed for our plain-text extraction.
type RichTextBlock = { text?: string; type?: string }

type PrismicProgram = {
  id: string
  uid: string | null
  url: string | null                     // canonical link resolver URL
  first_publication_date: string
  last_publication_date: string
  data: {
    title?: RichTextBlock[]
    excerpt_rich?: RichTextBlock[]
    event_details?: RichTextBlock[]
    body?: unknown[]                     // Slice Zone — heterogeneous
    location?: RichTextBlock[]
    alternate_location?: RichTextBlock[] | string | null
    event_main_datetime?: string
    event_main_end_datetime?: string | null
    dates?: unknown[]
    price?: string | null
    is_paid_ticketing?: boolean
    sold_out?: boolean
    cancelled?: boolean
    is_microsite_program?: boolean
    hide_detail_page?: boolean
    hide_membership?: boolean
    external_page_url?: string | null
    genre?: unknown
    subgenre?: unknown
    tag?: unknown
    age_groups?: unknown[]
    content_type?: string | null
  }
}

type PrismicApiRoot = {
  refs: { id: string; ref: string; isMasterRef?: boolean }[]
}

type PrismicSearchResponse = {
  page: number
  total_pages: number
  total_results_size: number
  results: PrismicProgram[]
}

function richText(blocks: RichTextBlock[] | undefined): string | null {
  if (!blocks?.length) return null
  const s = blocks.map((b) => b.text ?? '').filter(Boolean).join(' ').trim()
  return s || null
}

function paragraphText(value: RichTextBlock[] | string | null | undefined): string | null {
  if (!value) return null
  if (typeof value === 'string') return value.trim() || null
  return richText(value)
}

// NYHS uses Prismic linked-doc types (with .type / .uid / .data) for genre/tag.
// We only need a display label, so pull whatever text field is present.
function linkedDocLabel(linked: unknown): string | null {
  if (!linked || typeof linked !== 'object') return null
  const obj = linked as Record<string, unknown>
  const data = obj.data
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    if (typeof d.name === 'string' && d.name.trim()) return d.name.trim()
    if (Array.isArray(d.title)) return richText(d.title as RichTextBlock[])
  }
  if (typeof obj.slug === 'string') return obj.slug
  return null
}

function admissionFrom(p: PrismicProgram['data']): EventAdmissionType {
  if (p.is_paid_ticketing) return 'ticket_paid'
  // Free NYHS programs almost always require an RSVP; walk_in would be misleading.
  return 'reserve'
}

async function fetchMasterRef(): Promise<string> {
  const res = await fetch(PRISMIC_ROOT, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`Prismic API root ${res.status}`)
  const root = (await res.json()) as PrismicApiRoot
  const master = root.refs.find((r) => r.isMasterRef) ?? root.refs[0]
  if (!master) throw new Error('Prismic API returned no refs')
  return master.ref
}

export async function fetchNyHistoricalEvents(opts: FetchOptions): Promise<Candidate[]> {
  const masterRef = await fetchMasterRef()
  const pageSize = opts.pageSize ?? PER_PAGE
  const maxPages = opts.maxPages ?? DEFAULT_MAX_PAGES
  // Prismic's date.after predicate rejects ISO strings with milliseconds;
  // it accepts either yyyy-MM-dd or yyyy-MM-dd'T'HH:mm:ssZ. Date-only is
  // fine — we'll still include events happening later today.
  const fromIso = opts.windowStart.toISOString().slice(0, 10)

  const out: NormalizedEvent[] = []
  for (let page = 1; page <= maxPages; page++) {
    const params = new URLSearchParams()
    params.set('ref', masterRef)
    // Prismic composite predicates — space-separated `[[pred1][pred2]]` inside q.
    params.set(
      'q',
      `[[at(document.type,"program")][date.after(my.program.event_main_datetime,"${fromIso}")]]`,
    )
    params.set('orderings', '[my.program.event_main_datetime]')      // ascending → soonest first
    params.set('pageSize', String(pageSize))
    params.set('page', String(page))
    // Explicitly include the linked-doc types we surface in the classifier.
    params.set('fetchLinks', 'program_genre.name,program_tag.name,program_age_group.name')

    const res = await fetch(`${PRISMIC_ROOT}/documents/search?${params}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Prismic search ${res.status}: ${body.slice(0, 300)}`)
    }
    const body = (await res.json()) as PrismicSearchResponse

    for (const prog of body.results) {
      const normalized = await normalize(prog, opts)
      if (normalized) out.push(normalized)
    }

    if (body.page >= body.total_pages) break
  }

  return out.map<ClassifyCandidate>((event) => ({
    kind: 'classify',
    source: event.source,
    external_id: event.external_id,
    event,
  }))
}

async function normalize(prog: PrismicProgram, opts: FetchOptions): Promise<NormalizedEvent | null> {
  const d = prog.data
  if (d.cancelled || d.hide_detail_page || d.is_microsite_program) return null

  const startIso = d.event_main_datetime
  if (!startIso) return null
  const startsAt = new Date(startIso)
  if (Number.isNaN(startsAt.getTime())) return null
  if (startsAt < opts.windowStart || startsAt > opts.windowEnd) return null

  const externalId = `nyhs:${prog.id}`
  if (opts.seenExternalIds.has(externalId)) return null

  const title = richText(d.title)
  if (!title) return null

  const description = richText(d.excerpt_rich) ?? richText(d.event_details)
  const location = await resolveLocation(d)
  if (!location) return null

  const genre = linkedDocLabel(d.genre)
  const contentType = typeof d.content_type === 'string' ? d.content_type : null
  const eventType = [contentType, genre].filter(Boolean).join(' / ') || null

  const ageGroupLabels = Array.isArray(d.age_groups)
    ? d.age_groups.map(linkedDocLabel).filter((x): x is string => !!x)
    : []

  const canonicalUrl = prog.url
    ?? (prog.uid ? `https://www.nyhistory.org/programs/${prog.uid}` : `https://www.nyhistory.org`)

  return {
    source: 'nyhs',
    external_id: externalId,
    title,
    description,
    date: startsAt.toISOString(),
    venue_name: location.name,
    street_address: location.street_address,
    borough: location.borough,
    latitude: location.latitude,
    longitude: location.longitude,
    neighborhood: location.neighborhood,
    admission_type: admissionFrom(d),
    external_url: canonicalUrl,
    event_type: eventType,
    audience: ageGroupLabels.join(', ') || null,
    source_display_name: 'New York Historical',
  }
}

// Programs default to the main NYHS building. If Prismic has an explicit
// alternate_location string, geocode that instead — the runner would do the
// same fallback, but doing it here means the returned NormalizedEvent
// already has coords (matches the branch-based NYPL flow).
async function resolveLocation(d: PrismicProgram['data']): Promise<{
  name: string
  street_address: string | null
  borough: string | null
  latitude: number
  longitude: number
  neighborhood: string | null
} | null> {
  const alt = paragraphText(d.alternate_location as RichTextBlock[] | string | null | undefined)
  if (alt) {
    const geo = await forwardGeocode(alt)
    if (geo) {
      return {
        name: alt,
        street_address: alt,
        borough: geo.borough,
        latitude: geo.lat,
        longitude: geo.lng,
        neighborhood: geo.neighborhood,
      }
    }
    return null
  }
  return NEW_YORK_HISTORICAL
}
