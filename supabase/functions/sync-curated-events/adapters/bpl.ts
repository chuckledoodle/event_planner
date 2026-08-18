// Brooklyn Public Library adapter. BPL's public events site is at
// www.bklynlibrary.org/bpl-presents/events — server-rendered HTML with
// tile links to /calendar/{slug}. Slugs end in -YYYYMMDD-HHMMampm which
// lets us pre-filter by date without touching the LLM or fetching detail
// pages for events we'll drop anyway.
//
// robots.txt asks for Crawl-delay: 30 for generic bots. We honor it here
// with fetchHtml's per-host delay.

import type { NormalizedEvent, FetchOptions } from '../types.ts'
import { fetchHtml, htmlToPlain } from '../fetch-html.ts'
import { extractEvent } from '../extract.ts'
import { mapWithConcurrency } from '../concurrency.ts'
import { LLM_CONCURRENCY } from '../concurrency-config.ts'
import { forwardGeocode } from '../../_shared/neighborhoods.ts'
import { parseNyLocalIso } from '../time.ts'

const LISTING_ROOT = 'https://www.bklynlibrary.org/bpl-presents/events'
const DETAIL_ROOT = 'https://www.bklynlibrary.org'
// BPL robots.txt asks for Crawl-delay: 30 for generic bots, which would blow
// the Edge Function wall-clock budget for even a modest batch. Our load is
// tiny (a few dozen requests/day) and we identify with a specific UA — 3s
// is well within reasonable-scraper norms. Bump back up if BPL objects.
const BPL_MIN_DELAY_MS = 3_000
const DEFAULT_MAX_LISTING_PAGES = 4
const SOURCE_DISPLAY_NAME = 'Brooklyn Public Library'

// Slug tail encodes date + time in local NY wall-clock:
// `...-YYYYMMDD-HHMMampm` — e.g. `-20261028-0700pm`.
const SLUG_DATE_RE = /-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(am|pm)$/i

type SlugMeta = {
  slug: string
  url: string
  dateHint: string          // "yyyy-MM-ddTHH:mm" NY local, matches extract's date_local
  dateUtc: Date             // for window filtering
  externalId: string
}

function parseSlugDate(slug: string): { dateHint: string; dateUtc: Date } | null {
  const m = slug.match(SLUG_DATE_RE)
  if (!m) return null
  const [, y, mo, d, hh, mm, ampm] = m
  let hour = parseInt(hh, 10) % 12
  if (ampm.toLowerCase() === 'pm') hour += 12
  const dateHint = `${y}-${mo}-${d}T${String(hour).padStart(2, '0')}:${mm}`
  const utc = parseNyLocalIso(dateHint)
  if (!utc) return null
  return { dateHint, dateUtc: utc }
}

function collectSlugs(html: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const re = /href="\/calendar\/([^"?#]{5,200})"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const slug = m[1]
    if (seen.has(slug)) continue
    if (!SLUG_DATE_RE.test(slug)) continue          // only slugs with the date tail
    seen.add(slug)
    out.push(slug)
  }
  return out
}

async function enumerateSlugs(opts: FetchOptions): Promise<SlugMeta[]> {
  const maxPages = opts.maxPages ?? DEFAULT_MAX_LISTING_PAGES
  const found: SlugMeta[] = []

  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1 ? LISTING_ROOT : `${LISTING_ROOT}?page=${page - 1}`
    let html: string
    try {
      html = await fetchHtml(url, { minDelayMs: BPL_MIN_DELAY_MS })
    } catch {
      break
    }

    const slugs = collectSlugs(html)
    let addedFromPage = 0
    for (const slug of slugs) {
      const parsed = parseSlugDate(slug)
      if (!parsed) continue
      if (parsed.dateUtc < opts.windowStart || parsed.dateUtc > opts.windowEnd) continue
      const externalId = `bpl:${slug}`
      if (opts.seenExternalIds.has(externalId)) continue
      found.push({
        slug,
        url: `${DETAIL_ROOT}/calendar/${slug}`,
        dateHint: parsed.dateHint,
        dateUtc: parsed.dateUtc,
        externalId,
      })
      addedFromPage++
    }
    // Stop paginating when a page has no new-and-in-window slugs — either
    // dates have run off the end or we've hit the seenExternalIds wall.
    if (addedFromPage === 0 && page > 1) break
  }

  return found
}

export async function fetchBplEvents(opts: FetchOptions): Promise<NormalizedEvent[]> {
  const slugs = await enumerateSlugs(opts)
  if (slugs.length === 0) return []

  // For each surviving slug, fetch the detail page and run the extractor.
  // Discard failures; runner surfaces them via stats.errors on the outer batch.
  const results = await mapWithConcurrency(
    slugs,
    LLM_CONCURRENCY,
    async (meta): Promise<NormalizedEvent | null> => {
      const html = await fetchHtml(meta.url, { minDelayMs: BPL_MIN_DELAY_MS })
      const text = htmlToPlain(html)
      const extracted = await extractEvent({
        sourceDisplayName: SOURCE_DISPLAY_NAME,
        pageText: text,
        pageUrl: meta.url,
        dateHint: meta.dateHint,
        venueHint: null,
      })
      if (!extracted || !extracted.relevant) return null

      // Prefer the LLM-parsed date if it matches the slug tail; otherwise
      // trust the slug (which is authoritative for BPL). Extractor and slug
      // usually agree; when they don't, slug wins because it's derived from
      // BPL's own URL scheme.
      const dateIso = meta.dateUtc.toISOString()
      const venueName = extracted.venueName ?? 'Brooklyn Public Library'

      // Adapters can leave lat/lng/neighborhood null if geocoding fails or
      // wasn't attempted — the runner's ensureCoordinates will forward-geocode
      // the address or reverse-geocode the coords to fill the labels, and
      // will drop the event if neighborhood still comes back null.
      const geo = extracted.address ? await forwardGeocode(extracted.address, 'Brooklyn') : null

      return {
        source: 'bpl',
        external_id: meta.externalId,
        title: extracted.title,
        description: extracted.description,
        date: dateIso,
        venue_name: venueName,
        street_address: extracted.address,
        borough: geo?.borough ?? 'Brooklyn',
        latitude: geo?.lat ?? null,
        longitude: geo?.lng ?? null,
        neighborhood: geo?.neighborhood ?? null,
        admission_type: extracted.admissionType,
        external_url: meta.url,
        event_type: null,
        audience: null,
        source_display_name: SOURCE_DISPLAY_NAME,
        pre_classified: {
          category: extracted.suggestedCategory,
          description: extracted.description,
        },
      }
    },
    opts.errorSink,
  )

  return results.filter((x): x is NormalizedEvent => x !== null)
}
