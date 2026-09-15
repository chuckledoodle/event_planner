// Public Records adapter. publicrecords.nyc (WordPress) server-renders its
// full calendar on the homepage as a table of anchor rows:
//   <a class="event table-row" href="{dice link}" data-id="{n}">
//     <div class="table-cell date">{Wkdy M.D}<br>{Club|Live}, {h:mm am},<br>
//       <span class="location">{room}</span></div>
//     <div class="table-cell title">{artists} …</div> …
//   </a>
// The `Club`/`Live` label pre-categorizes each row (club night → nightlife,
// live show → music), so the LLM is skipped (fast-path). Dates carry no year,
// so we resolve to the nearest future occurrence.

import type { EventAdmissionType } from '../../_shared/types.ts'
import type { EventCategory } from '../../_shared/event-categories.ts'
import type { Candidate, ClassifyCandidate, NormalizedEvent, FetchOptions } from '../types.ts'
import { fetchHtml } from '../fetch-html.ts'
import { parseNyLocalIso } from '../time.ts'

const LISTING_URL = 'https://publicrecords.nyc/'
// 233 Butler St, Gowanus. Coords pin the map; neighborhood filled by processor.
const VENUE = { name: 'Public Records', street_address: '233 Butler Street, Brooklyn, NY 11217', borough: 'Brooklyn', lat: 40.68207, lng: -73.98647 }
const PR_MIN_DELAY_MS = 2_000

const ROW_RE = /<a[^>]*class="event table-row"[^>]*href="([^"]+)"[^>]*data-id="(\d+)"[^>]*>([\s\S]*?)<\/a>/g

type Row = { url: string; dataId: string; dateCell: string; titleCell: string }

function extractRows(html: string): Row[] {
  const rows: Row[] = []
  let m: RegExpExecArray | null
  while ((m = ROW_RE.exec(html))) {
    const inner = m[3]
    const date = inner.match(/<div class="table-cell date">([\s\S]*?)<\/div>/)
    const title = inner.match(/<div class="table-cell title">([\s\S]*?)<\/div>/)
    if (!date || !title) continue
    rows.push({ url: m[1], dataId: m[2], dateCell: date[1], titleCell: title[1] })
  }
  return rows
}

function cleanText(html: string): string {
  return html
    .replace(/<span class="[^"]*get-tickets[^"]*">[\s\S]*?<\/span>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

// Resolve "M.D" + "h:mm am" (NY-local, no year) to a UTC instant, choosing the
// nearest future year so a December row seen in January lands next year.
function resolveDate(dateText: string, now: Date): Date | null {
  const md = dateText.match(/(\d{1,2})\.(\d{1,2})/)
  const tm = dateText.match(/(\d{1,2}):(\d{2})\s*([ap])m/i)
  if (!md || !tm) return null   // no start time listed: skip, don't guess
  const month = parseInt(md[1], 10)
  const day = parseInt(md[2], 10)
  let hour = parseInt(tm[1], 10) % 12
  if (tm[3].toLowerCase() === 'p') hour += 12
  const minute = parseInt(tm[2], 10)
  const nowYear = now.getUTCFullYear()
  for (const year of [nowYear, nowYear + 1]) {
    const hint = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    const utc = parseNyLocalIso(hint)
    if (utc && utc.getTime() >= now.getTime() - 36 * 3600_000) return utc
  }
  return null
}

// First token of the date cell's second line is the programme type.
function category(dateText: string): EventCategory {
  return /\bclub\b/i.test(dateText) ? 'nightlife' : 'music'
}

export async function fetchPublicRecordsEvents(opts: FetchOptions): Promise<Candidate[]> {
  let html: string
  try {
    html = await fetchHtml(LISTING_URL, { minDelayMs: PR_MIN_DELAY_MS })
  } catch (err) {
    opts.errorSink?.push(`public_records: ${err instanceof Error ? err.message : String(err)}`)
    return []
  }

  const now = new Date()
  const cap = opts.maxPages === 1 ? (opts.pageSize ?? 5) : Infinity
  const out: ClassifyCandidate[] = []
  for (const row of extractRows(html)) {
    if (out.length >= cap) break
    const date = resolveDate(cleanText(row.dateCell), now)
    if (!date) continue
    if (date < opts.windowStart || date > opts.windowEnd) continue

    const externalId = `public_records:${row.dataId}`
    if (opts.seenExternalIds.has(externalId)) continue

    const title = cleanText(row.titleCell)
    if (!title) continue

    const event: NormalizedEvent = {
      source: 'public_records',
      external_id: externalId,
      title,
      description: null,
      date: date.toISOString(),
      venue_name: VENUE.name,
      street_address: VENUE.street_address,
      borough: VENUE.borough,
      latitude: VENUE.lat,
      longitude: VENUE.lng,
      neighborhood: null,
      admission_type: row.url.includes('dice.fm') ? 'ticket_paid' as EventAdmissionType : null,
      external_url: row.url,
      event_type: null,
      audience: null,
      source_display_name: VENUE.name,
    }
    out.push({ kind: 'classify', source: 'public_records', external_id: externalId, event, preClassified: { category: category(cleanText(row.dateCell)) } })
  }
  return out
}
