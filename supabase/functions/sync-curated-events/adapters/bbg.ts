// Brooklyn Botanic Garden adapter. Custom CMS, no JSON-LD, no ICS. Listing
// at /visit/calendar; detail pages at /visit/event/{slug}. Single-venue
// (BBG's main campus). Members-only events dropped upstream by the LLM
// prompt (it treats "members-only" as not relevant for our audience).

import type { Candidate, ExtractCandidate, FetchOptions } from '../types.ts'
import { fetchHtml, htmlToPlain } from '../fetch-html.ts'
import { BROOKLYN_BOTANIC_GARDEN } from '../venues/single-venue.ts'

const LISTING_ROOT = 'https://www.bbg.org/visit/calendar'
const DETAIL_ROOT = 'https://www.bbg.org'
const BBG_MIN_DELAY_MS = 3_000
const DEFAULT_MAX_LISTING_PAGES = 2
const SOURCE_DISPLAY_NAME = 'Brooklyn Botanic Garden'

type Meta = { slug: string; url: string; externalId: string }

function collectSlugs(html: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const re = /href="\/visit\/event\/([^"?#]{2,120})"/g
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
    const html = await fetchHtml(url, { minDelayMs: BBG_MIN_DELAY_MS })
    const slugs = collectSlugs(html)
    if (slugs.length === 0 && page === 1) {
      throw new Error(`BBG listing had no event slugs (html ${html.length}b, head: ${html.slice(0, 160)})`)
    }
    let added = 0
    for (const slug of slugs) {
      const externalId = `bbg:${slug}`
      if (opts.seenExternalIds.has(externalId)) continue
      found.push({ slug, url: `${DETAIL_ROOT}/visit/event/${slug}`, externalId })
      added++
    }
    if (added === 0 && page > 1) break
  }
  return found
}

export async function fetchBbgEvents(opts: FetchOptions): Promise<Candidate[]> {
  const slugs = await enumerateSlugs(opts)
  if (slugs.length === 0) return []

  const out: ExtractCandidate[] = []
  for (const meta of slugs) {
    try {
      const html = await fetchHtml(meta.url, { minDelayMs: BBG_MIN_DELAY_MS })
      const pageText = htmlToPlain(html)
      out.push({
        kind: 'extract',
        source: 'bbg',
        external_id: meta.externalId,
        page_url: meta.url,
        page_text: pageText,
        date_hint: null,
        venue_hint: BROOKLYN_BOTANIC_GARDEN.name,
        source_display_name: SOURCE_DISPLAY_NAME,
        partial: {
          date: null,
          venue_name: BROOKLYN_BOTANIC_GARDEN.name,
          borough: BROOKLYN_BOTANIC_GARDEN.borough,
          latitude: BROOKLYN_BOTANIC_GARDEN.latitude,
          longitude: BROOKLYN_BOTANIC_GARDEN.longitude,
          neighborhood: BROOKLYN_BOTANIC_GARDEN.neighborhood,
        },
      })
    } catch (err) {
      opts.errorSink?.push(`BBG fetch ${meta.slug}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return out
}
