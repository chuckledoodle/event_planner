// Queens Public Library adapter. Drupal-backed site with server-rendered
// event listings at www.queenslibrary.org/calendar and detail pages at
// /event/{numeric-id}-{mmdd}. Unlike BPL, the slug doesn't encode the year,
// so we can't fully parse a date from the URL — the LLM extractor (in the
// processor stage) does it off the detail page text.
//
// The listing is protected by an F5 / BIG-IP WAF that has been flaky under
// scraper traffic. If the listing fetch fails outright, we throw so the
// outer runner surfaces the error — better than silently returning nothing.

import type { Candidate, ExtractCandidate, FetchOptions } from '../types.ts'
import { fetchHtml, htmlToPlain } from '../fetch-html.ts'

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

export async function fetchQplEvents(opts: FetchOptions): Promise<Candidate[]> {
  const slugs = await enumerateSlugs(opts)
  if (slugs.length === 0) return []

  const out: ExtractCandidate[] = []
  for (const meta of slugs) {
    try {
      const html = await fetchHtml(meta.url, { minDelayMs: QPL_MIN_DELAY_MS })
      const pageText = htmlToPlain(html)
      out.push({
        kind: 'extract',
        source: 'qpl',
        external_id: meta.externalId,
        page_url: meta.url,
        page_text: pageText,
        date_hint: null,
        venue_hint: null,
        source_display_name: SOURCE_DISPLAY_NAME,
        partial: {
          date: null,
          venue_name: 'Queens Public Library',
          borough: 'Queens',
          latitude: null,
          longitude: null,
          neighborhood: null,
        },
      })
    } catch (err) {
      opts.errorSink?.push(`QPL fetch ${meta.slug}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return out
}
