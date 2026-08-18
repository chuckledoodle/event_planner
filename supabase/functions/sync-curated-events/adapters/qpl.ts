// Queens Public Library adapter. Drupal-backed site with server-rendered
// event listings at www.queenslibrary.org/calendar and detail pages at
// /event/{numeric-id}-{mmdd}. Unlike BPL, the slug doesn't encode the year,
// so we can't fully parse a date from the URL — the LLM extractor does it
// off the detail page.
//
// The listing is protected by an F5 / BIG-IP WAF that has been flaky under
// scraper traffic. If the listing fetch fails outright, we return an empty
// batch and let the outer runner surface the error — better than crashing
// the whole cron.

import type { NormalizedEvent, FetchOptions } from '../types.ts'
import { fetchHtml, htmlToPlain } from '../fetch-html.ts'
import { extractEvent } from '../extract.ts'
import { mapWithConcurrency } from '../concurrency.ts'
import { LLM_CONCURRENCY } from '../concurrency-config.ts'
import { forwardGeocode, lookupBoroughByCoords, lookupNeighborhoodByCoords } from '../../_shared/neighborhoods.ts'
import { parseNyLocalIso } from '../time.ts'

const LISTING_ROOT = 'https://www.queenslibrary.org/calendar'
const DETAIL_ROOT = 'https://www.queenslibrary.org'
const QPL_MIN_DELAY_MS = 3_000
const DEFAULT_MAX_LISTING_PAGES = 3
const SOURCE_DISPLAY_NAME = 'Queens Public Library'

type Meta = { slug: string; url: string; externalId: string }

function collectSlugs(html: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const re = /href="\/event\/([^"?#]{3,200})"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const slug = m[1]
    if (seen.has(slug)) continue
    seen.add(slug)
    out.push(slug)
  }
  return out
}

async function enumerateSlugs(opts: FetchOptions): Promise<Meta[]> {
  const maxPages = opts.maxPages ?? DEFAULT_MAX_LISTING_PAGES
  const found: Meta[] = []
  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1 ? LISTING_ROOT : `${LISTING_ROOT}?page=${page - 1}`
    let html: string
    try {
      html = await fetchHtml(url, { minDelayMs: QPL_MIN_DELAY_MS })
    } catch (err) {
      // WAF challenge or transient failure — abort listing enumeration,
      // return what we have. The runner reports the error in stats.
      throw new Error(`QPL listing page ${page} failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    const slugs = collectSlugs(html)
    let added = 0
    for (const slug of slugs) {
      const externalId = `qpl:${slug}`
      if (opts.seenExternalIds.has(externalId)) continue
      found.push({ slug, url: `${DETAIL_ROOT}/event/${slug}`, externalId })
      added++
    }
    if (added === 0 && page > 1) break
  }
  return found
}

export async function fetchQplEvents(opts: FetchOptions): Promise<NormalizedEvent[]> {
  const slugs = await enumerateSlugs(opts)
  if (slugs.length === 0) return []

  const results = await mapWithConcurrency(
    slugs,
    LLM_CONCURRENCY,
    async (meta): Promise<NormalizedEvent | null> => {
      const html = await fetchHtml(meta.url, { minDelayMs: QPL_MIN_DELAY_MS })
      const text = htmlToPlain(html)
      const extracted = await extractEvent({
        sourceDisplayName: SOURCE_DISPLAY_NAME,
        pageText: text,
        pageUrl: meta.url,
        dateHint: null,
        venueHint: null,
      })
      if (!extracted || !extracted.relevant) return null
      if (!extracted.dateIso) return null

      const startsAt = parseNyLocalIso(extracted.dateIso)
      if (!startsAt) return null
      if (startsAt < opts.windowStart || startsAt > opts.windowEnd) return null

      const geo = extracted.address ? await forwardGeocode(extracted.address, 'Queens') : null
      const lat = geo?.lat ?? null
      const lng = geo?.lng ?? null

      return {
        source: 'qpl',
        external_id: meta.externalId,
        title: extracted.title,
        description: extracted.description,
        date: startsAt.toISOString(),
        venue_name: extracted.venueName ?? 'Queens Public Library',
        street_address: extracted.address,
        borough: lat !== null && lng !== null ? lookupBoroughByCoords(lat, lng) ?? 'Queens' : 'Queens',
        latitude: lat,
        longitude: lng,
        neighborhood: lat !== null && lng !== null ? lookupNeighborhoodByCoords(lat, lng) : null,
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
