import type { Event, EventSource } from '@/types/database'
import { forwardGeocode } from '@/lib/neighborhoods'
import { classifyEvent, isKidFamilyEvent } from '@/lib/event-categories'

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

type EventInsert = Omit<Event, 'id' | 'created_at' | 'created_by' | 'series_id'>

const BOROUGH_MAP: Record<string, string> = {
  Mn: 'Manhattan',
  Bk: 'Brooklyn',
  Qn: 'Queens',
  Bx: 'Bronx',
  SI: 'Staten Island',
}

export function stripHtml(html: string): string {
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

export async function fetchNycEvents(apiKey: string, maxPages = Infinity): Promise<EventInsert[]> {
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
      {
      headers: { 'Ocp-Apim-Subscription-Key': apiKey },
      cache: 'no-store',
    })

    if (!res.ok) throw new Error(`NYC API ${res.status}`)

    const data: NycResponse = await res.json()
    numPages = data.pagination.numPages

    for (const item of data.items) {
      if (item.canceled || seen.has(item.guid)) continue
      seen.add(item.guid)
      if (isKidFamilyEvent(item.name)) continue   // kids/family out of scope
      const borough = BOROUGH_MAP[item.boroughs?.[0]]
      if (!borough) continue

      const addressStr = item.location || item.address || ''
      const geo = addressStr ? await forwardGeocode(addressStr, borough) : null
      // Non-user events must be pinnable — skip anything the geocoder
      // couldn't place. Users can still add manual events without an address.
      if (!geo) continue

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
