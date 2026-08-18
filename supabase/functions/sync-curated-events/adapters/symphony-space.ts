// Symphony Space adapter. Custom "Eyekiller" CMS, no JSON-LD, no ICS.
// Listing at /events; detail pages at /events/{slug}. Single venue (Peter
// Norton Symphony Space on the Upper West Side).

import type { NormalizedEvent, FetchOptions } from '../types.ts'
import { fetchHtml, htmlToPlain } from '../fetch-html.ts'
import { extractEvent } from '../extract.ts'
import { mapWithConcurrency } from '../concurrency.ts'
import { LLM_CONCURRENCY } from '../concurrency-config.ts'
import { SYMPHONY_SPACE } from '../venues/single-venue.ts'
import { parseNyLocalIso } from '../time.ts'

const LISTING_ROOT = 'https://www.symphonyspace.org/events'
const DETAIL_ROOT = 'https://www.symphonyspace.org'
const SYM_MIN_DELAY_MS = 3_000
const DEFAULT_MAX_LISTING_PAGES = 2
const SOURCE_DISPLAY_NAME = 'Symphony Space'

type Meta = { slug: string; url: string; externalId: string }

function collectSlugs(html: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  // Symphony Space hrefs are absolute; the /events/calendar route is a picker
  // page we don't want to follow as an event.
  const re = /href="https?:\/\/www\.symphonyspace\.org\/events\/([^"?#\/]{3,160})"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const slug = m[1]
    if (seen.has(slug)) continue
    if (slug === 'calendar') continue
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
    const html = await fetchHtml(url, { minDelayMs: SYM_MIN_DELAY_MS })
    const slugs = collectSlugs(html)
    if (slugs.length === 0 && page === 1) {
      throw new Error(`Symphony Space listing had no event slugs (html ${html.length}b, head: ${html.slice(0, 160)})`)
    }
    let added = 0
    for (const slug of slugs) {
      const externalId = `symphony_space:${slug}`
      if (opts.seenExternalIds.has(externalId)) continue
      found.push({ slug, url: `${DETAIL_ROOT}/events/${slug}`, externalId })
      added++
    }
    if (added === 0 && page > 1) break
  }
  return found
}

export async function fetchSymphonySpaceEvents(opts: FetchOptions): Promise<NormalizedEvent[]> {
  const slugs = await enumerateSlugs(opts)
  if (slugs.length === 0) return []

  const results = await mapWithConcurrency(
    slugs,
    LLM_CONCURRENCY,
    async (meta): Promise<NormalizedEvent | null> => {
      const html = await fetchHtml(meta.url, { minDelayMs: SYM_MIN_DELAY_MS })
      const text = htmlToPlain(html)
      const extracted = await extractEvent({
        sourceDisplayName: SOURCE_DISPLAY_NAME,
        pageText: text,
        pageUrl: meta.url,
        dateHint: null,
        venueHint: SYMPHONY_SPACE.name,
      })
      if (!extracted || !extracted.relevant) return null
      if (!extracted.dateIso) return null

      const startsAt = parseNyLocalIso(extracted.dateIso)
      if (!startsAt) return null
      if (startsAt < opts.windowStart || startsAt > opts.windowEnd) return null

      return {
        source: 'symphony_space',
        external_id: meta.externalId,
        title: extracted.title,
        description: extracted.description,
        date: startsAt.toISOString(),
        venue_name: extracted.venueName ?? SYMPHONY_SPACE.name,
        street_address: SYMPHONY_SPACE.street_address,
        borough: SYMPHONY_SPACE.borough,
        latitude: SYMPHONY_SPACE.latitude,
        longitude: SYMPHONY_SPACE.longitude,
        neighborhood: SYMPHONY_SPACE.neighborhood,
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
