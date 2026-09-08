// Sync NYC.gov calendar events into public.events.
// Scheduled by pg_cron; can also be invoked manually via `supabase functions invoke`.
// Query param ?test=true limits to page 1 for quick verification.

import { createAdminClient } from '../_shared/supabase.ts'
import { forwardGeocode } from '../_shared/neighborhoods.ts'
import { classifyEvent, isCivicNoticeEvent, isKidFamilyEvent } from '../_shared/event-categories.ts'
import type { EventInsert, EventSource } from '../_shared/types.ts'

type NycItem = {
  id: number
  guid: string
  sequence: number
  name: string
  desc?: string
  shortDesc?: string
  startDate: string
  location?: string
  address?: string
  boroughs: string[]
  imageUrl?: string
  permalink: string
  canceled: boolean
}

type NycResponse = {
  items: NycItem[]
  pagination: { currentPage: number; numPages: number }
}

const BOROUGH_MAP: Record<string, string> = {
  Mn: 'Manhattan',
  Bk: 'Brooklyn',
  Qn: 'Queens',
  Bx: 'Bronx',
  SI: 'Staten Island',
}

function stripHtml(html: string): string {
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
    .trim()
}

function formatApiDate(date: Date, endOfDay: boolean): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const y = date.getFullYear()
  return `${m}/${d}/${y}+${endOfDay ? '11:59+PM' : '12:00+AM'}`
}

async function fetchNycEvents(apiKey: string, maxPages = Infinity): Promise<EventInsert[]> {
  const now = new Date()
  const end = new Date(now)
  end.setDate(end.getDate() + 60)

  const startDate = formatApiDate(now, false)
  const endDate = formatApiDate(end, true)

  const seen = new Set<string>()
  const events: EventInsert[] = []
  let page = 1
  let numPages = 1

  while (page <= numPages && page <= maxPages) {
    const res = await fetch(
      `https://api.nyc.gov/calendar/search?startDate=${startDate}&endDate=${endDate}&sort=DATE&agency=nyc_gov&categoryOperator=OR&pageNumber=${page}`,
      { headers: { 'Ocp-Apim-Subscription-Key': apiKey } }
    )

    if (!res.ok) throw new Error(`NYC API ${res.status}`)

    const data: NycResponse = await res.json()
    numPages = data.pagination.numPages

    for (const item of data.items) {
      if (item.canceled || seen.has(item.guid)) continue
      seen.add(item.guid)
      if (isKidFamilyEvent(item.name)) continue   // kids/family out of scope
      if (isCivicNoticeEvent(item.name)) continue // agency notices / service listings
      const borough = BOROUGH_MAP[item.boroughs?.[0]]
      if (!borough) continue

      const addressStr = item.location || item.address || ''
      const geo = addressStr ? await forwardGeocode(addressStr, borough) : null
      // Non-user events must be pinnable AND land in a named neighborhood —
      // the neighborhood requirement is the Discover-eligibility gate,
      // enforced at ingest so we don't spend downstream storage on rows the
      // app will never surface.
      if (!geo || !geo.neighborhood) continue

      events.push({
        title: item.name,
        description: item.desc ? stripHtml(item.desc) : (item.shortDesc ?? null),
        date: item.startDate,
        venue_name: addressStr,
        borough,
        cover_image_url: item.imageUrl ?? null,
        external_url: item.permalink,
        external_id: item.guid,
        source: 'nyc_gov' as EventSource,
        latitude: geo.lat,
        longitude: geo.lng,
        neighborhood: geo.neighborhood,
        street_address: null,
        admission_type: null,
        visibility: 'public',
        category: classifyEvent({ title: item.name, venueName: addressStr, source: 'nyc_gov' }),
      })
    }

    page++
  }

  return events
}

Deno.serve(async (req) => {
  const apiKey = Deno.env.get('NYC_GOV_API_KEY')
  if (!apiKey) return new Response(JSON.stringify({ error: 'NYC_GOV_API_KEY not set' }), { status: 500 })

  try {
    const test = new URL(req.url).searchParams.get('test') === 'true'
    const events = await fetchNycEvents(apiKey, test ? 1 : Infinity)
    const supabase = createAdminClient()

    const { data, error } = await supabase
      .from('events')
      .upsert(events, { onConflict: 'source,external_id' })
      .select('id')

    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 })

    return new Response(JSON.stringify({ synced: data?.length ?? 0 }), {
      headers: { 'content-type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 })
  }
})
