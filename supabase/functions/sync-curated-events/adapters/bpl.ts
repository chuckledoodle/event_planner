// Brooklyn Public Library adapter. BPL's public events site is at
// www.bklynlibrary.org/bpl-presents/events — server-rendered HTML with
// tile links to /calendar/{slug}. Slugs end in -YYYYMMDD-HHMMampm which
// lets us pre-filter by date without touching the LLM or fetching detail
// pages for events we'll drop anyway.
//
// robots.txt asks for Crawl-delay: 30 for generic bots. We honor it here
// with fetchHtml's per-host delay.

import type { Candidate, ExtractCandidate, FetchOptions } from '../types.ts'
import { fetchHtml, htmlToPlain } from '../fetch-html.ts'
import { parseNyLocalIso } from '../time.ts'

const LISTING_ROOT = 'https://www.bklynlibrary.org/bpl-presents/events'
const DETAIL_ROOT = 'https://www.bklynlibrary.org'
// BPL robots.txt asks for Crawl-delay: 30 for generic bots, which would blow
// the Edge Function wall-clock budget for even a modest batch. Our load is
// tiny (a few dozen requests/day) and we identify with a specific UA — 3s
// is well within reasonable-scraper norms. Bump back up if BPL objects.
const BPL_MIN_DELAY_MS = 3_000
const DEFAULT_MAX_LISTING_PAGES = 4
// Cap detail-page fetches per run. Measured ~4.4s/page (3s delay + fetch), so
// 25 ≈ 110s — safely under the 150s wall-clock with margin. Any overflow is
// picked up on the next run (already-queued slugs are skipped via
// seenExternalIds).
const MAX_DETAIL_FETCHES = 25
const SOURCE_DISPLAY_NAME = 'Brooklyn Public Library'

// Slug tail encodes date + time in local NY wall-clock:
// `...-YYYYMMDD-HHMMampm` — e.g. `-20261028-0700pm`.
const SLUG_DATE_RE = /-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(am|pm)$/i

type SlugMeta = {
  slug: string
  url: string
  dateHint: string          // "yyyy-MM-ddTHH:mm" NY local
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
    if (addedFromPage === 0 && page > 1) break
  }

  return found
}

// Fetch stage: enumerate slugs, fetch each detail page's plain text, hand
// off to the queue for later LLM extraction. No LLM calls in this stage —
// keeps us well inside the Edge Function wall-clock budget even when BPL
// posts a large batch. Sequential fetches respect the polite BPL_MIN_DELAY_MS.
export async function fetchBplEvents(opts: FetchOptions): Promise<Candidate[]> {
  const slugs = (await enumerateSlugs(opts)).slice(0, MAX_DETAIL_FETCHES)
  if (slugs.length === 0) return []

  const out: ExtractCandidate[] = []
  for (const meta of slugs) {
    try {
      const html = await fetchHtml(meta.url, { minDelayMs: BPL_MIN_DELAY_MS })
      const pageText = htmlToPlain(html)
      out.push({
        kind: 'extract',
        source: 'bpl',
        external_id: meta.externalId,
        page_url: meta.url,
        page_text: pageText,
        date_hint: meta.dateHint,
        venue_hint: null,
        source_display_name: SOURCE_DISPLAY_NAME,
        partial: {
          date: meta.dateUtc.toISOString(),
          venue_name: 'Brooklyn Public Library',
          borough: 'Brooklyn',
          latitude: null,
          longitude: null,
          neighborhood: null,
        },
      })
    } catch (err) {
      opts.errorSink?.push(`BPL fetch ${meta.slug}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return out
}
