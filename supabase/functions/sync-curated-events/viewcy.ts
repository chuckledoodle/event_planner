// Viewcy ingester. Viewcy (viewcy.com) is a Next.js ticketing platform used by
// a cluster of NYC acoustic / jazz / world / cabaret rooms. Each org page
// (/o/{handle}) server-renders that venue's full event catalog as a React
// Server Components (RSC) payload embedded in the HTML — including per-event
// coordinates, so no geocoding is needed. We reconstruct the RSC JSON, pull out
// the event objects, and normalize them into ClassifyCandidates (the LLM only
// judges relevance + category + polish).

import type { EventAdmissionType } from '../_shared/types.ts'
import type { ClassifyCandidate, NormalizedEvent, FetchOptions } from './types.ts'
import { fetchText } from './fetch-html.ts'
import { classifyEvent } from '../_shared/event-categories.ts'
import type { EventCategory } from '../_shared/event-categories.ts'

const ORIGIN = 'https://www.viewcy.com'
const VIEWCY_MIN_DELAY_MS = 2_000

// Viewcy category labels that aren't public bring-a-friend events (Jalopy sells
// music lessons/classes through Viewcy). Matches the instructional-class gate.
const DROP_CATEGORIES = new Set(['Private Lessons', 'Classes'])

type ViewcyLocation = {
  name?: string
  address?: string
  city?: string
  state?: string
  zipcode?: string
  latitude?: number
  longitude?: number
}

type ViewcyEvent = {
  id?: string
  name?: string
  description?: string
  startsAt?: string          // UTC ISO ("...Z")
  endsAt?: string
  url?: string               // relative, e.g. /event/slavic_soul_party_270
  shareUrl?: string
  categoryName?: string
  isFree?: boolean | null
  minPrice?: number | null
  price?: number | null
  location?: ViewcyLocation
}

// ---------- RSC payload reconstruction ---------- //

// Concatenate the strings pushed via self.__next_f.push([1,"…"]). Each pushed
// literal is a JSON string, so JSON.parse gives the correctly-unescaped chunk.
function rscText(html: string): string {
  const key = 'self.__next_f.push([1,'
  let out = ''
  let idx = 0
  for (;;) {
    const p = html.indexOf(key, idx)
    if (p < 0) break
    let i = p + key.length
    while (i < html.length && html[i] !== '"') i++
    let j = i + 1
    while (j < html.length) {
      const c = html[j]
      if (c === '\\') { j += 2; continue }
      if (c === '"') break
      j++
    }
    try { out += JSON.parse(html.slice(i, j + 1)) as string } catch { /* skip bad chunk */ }
    idx = j + 1
  }
  return out
}

// Smallest {...} object enclosing `pos` (brace-counted). Good enough for
// Viewcy's payloads; objects that fail to parse (rare, e.g. a brace inside a
// description) are skipped by the caller.
function enclosingObject(s: string, pos: number): string | null {
  let depth = 0
  let start = -1
  for (let i = pos; i >= 0; i--) {
    const c = s[i]
    if (c === '}') depth++
    else if (c === '{') { if (depth === 0) { start = i; break } depth-- }
  }
  if (start < 0) return null
  depth = 0
  for (let j = start; j < s.length; j++) {
    const c = s[j]
    if (c === '{') depth++
    else if (c === '}') { depth--; if (depth === 0) return s.slice(start, j + 1) }
  }
  return null
}

export function extractViewcyEvents(html: string): ViewcyEvent[] {
  const rsc = rscText(html)
  const out: ViewcyEvent[] = []
  const seen = new Set<string>()
  const re = /"startsAt":"20/g
  let m: RegExpExecArray | null
  while ((m = re.exec(rsc))) {
    const obj = enclosingObject(rsc, m.index)
    if (!obj) continue
    let d: ViewcyEvent
    try { d = JSON.parse(obj) as ViewcyEvent } catch { continue }
    if (!d.id || !d.name || !d.startsAt) continue
    if (seen.has(d.id)) continue
    seen.add(d.id)
    out.push(d)
  }
  return out
}

// ---------- normalization ---------- //

function boroughFromCity(city: string | undefined): string | null {
  switch ((city ?? '').trim()) {
    case 'New York':
    case 'Manhattan': return 'Manhattan'
    case 'Brooklyn': return 'Brooklyn'
    case 'Queens':
    case 'Long Island City':
    case 'Astoria': return 'Queens'
    case 'Bronx': return 'Bronx'
    case 'Staten Island': return 'Staten Island'
    default: return null
  }
}

function admissionFrom(ev: ViewcyEvent): EventAdmissionType | null {
  if (ev.isFree === true) return 'walk_in'
  const p = typeof ev.minPrice === 'number' ? ev.minPrice
    : typeof ev.price === 'number' ? ev.price : null
  if (p !== null && p > 0) return 'ticket_paid'
  return null
}

function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null
  return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || null
}

function absoluteUrl(ev: ViewcyEvent): string {
  if (ev.url?.startsWith('/')) return ORIGIN + ev.url
  if (ev.url?.startsWith('http')) return ev.url
  return ev.shareUrl ?? ORIGIN
}

// Viewcy's own category labels → our EventCategory. Anything unmapped falls
// back to the deterministic keyword classifier on the title. This drives the
// fast-path (no LLM) since these venues are curated and pre-filtered.
const CATEGORY_BY_VIEWCY: Record<string, EventCategory> = {
  Concerts: 'music',
  Parties: 'nightlife',
  'Dinner Parties': 'community',
}

function resolveCategory(ev: ViewcyEvent, venueName: string): EventCategory {
  const mapped = ev.categoryName ? CATEGORY_BY_VIEWCY[ev.categoryName] : undefined
  return mapped ?? classifyEvent({ title: ev.name ?? '', venueName, source: 'viewcy' })
}

// Fetch one Viewcy org page and normalize its in-window events.
export async function fetchViewcyOrg(handle: string, opts: FetchOptions): Promise<ClassifyCandidate[]> {
  const html = await fetchText(`${ORIGIN}/o/${handle}`, { minDelayMs: VIEWCY_MIN_DELAY_MS })
  const out: ClassifyCandidate[] = []
  for (const ev of extractViewcyEvents(html)) {
    if (ev.categoryName && DROP_CATEGORIES.has(ev.categoryName)) continue
    const loc = ev.location ?? {}
    if (typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') continue
    const start = new Date(ev.startsAt!)
    if (Number.isNaN(start.getTime())) continue
    if (start < opts.windowStart || start > opts.windowEnd) continue
    const externalId = `viewcy:${ev.id}`
    if (opts.seenExternalIds.has(externalId)) continue

    const venueName = loc.name ?? 'Viewcy'
    const address = [
      loc.address,
      loc.city,
      loc.state && loc.zipcode ? `${loc.state} ${loc.zipcode}` : (loc.state ?? loc.zipcode),
    ].filter(Boolean).join(', ') || null

    const event: NormalizedEvent = {
      source: 'viewcy',
      external_id: externalId,
      title: stripHtml(ev.name) ?? ev.name!,
      description: stripHtml(ev.description ?? null),
      date: start.toISOString(),
      venue_name: venueName,
      street_address: address,
      borough: boroughFromCity(loc.city),
      latitude: loc.latitude,
      longitude: loc.longitude,
      neighborhood: null,          // processor reverse-geocodes from coords
      admission_type: admissionFrom(ev),
      external_url: absoluteUrl(ev),
      event_type: ev.categoryName ?? null,
      audience: null,
      source_display_name: venueName,
    }
    out.push({
      kind: 'classify',
      source: 'viewcy',
      external_id: externalId,
      event,
      preClassified: { category: resolveCategory(ev, venueName) },
    })
  }
  return out
}
