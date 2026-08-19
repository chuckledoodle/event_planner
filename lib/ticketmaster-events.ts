import type { Event, EventSource } from '@/types/database'
import { classifyEvent, isKidFamilyEvent } from '@/lib/event-categories'
import { reverseGeocode } from '@/lib/neighborhoods'

type TmImage = {
  url: string
  ratio?: string
  width?: number
  height?: number
  fallback?: boolean
}

type TmVenue = {
  name?: string
  address?: { line1?: string }
  postalCode?: string
  location?: { latitude?: string; longitude?: string }
}

type TmEvent = {
  id: string
  name: string
  url: string
  dates: {
    start: {
      localDate?: string
      dateTime?: string
      dateTBD?: boolean
      dateTBA?: boolean
    }
    status?: { code: string }
  }
  images?: TmImage[]
  _embedded?: { venues?: TmVenue[] }
}

type TmResponse = {
  _embedded?: { events?: TmEvent[] }
  page: { size: number; totalElements: number; totalPages: number; number: number }
}

type EventInsert = Omit<Event, 'id' | 'created_at' | 'created_by' | 'series_id'>

const ZIP_BOROUGH: [string, string][] = [
  ['100', 'Manhattan'],
  ['101', 'Manhattan'],
  ['102', 'Manhattan'],
  ['104', 'Bronx'],
  ['103', 'Staten Island'],
  ['112', 'Brooklyn'],
  ['113', 'Queens'],
  ['114', 'Queens'],
  ['116', 'Queens'],
]

export function zipToBorough(zip: string | undefined): string | null {
  if (!zip) return null
  const prefix = zip.slice(0, 3)
  return ZIP_BOROUGH.find(([p]) => p === prefix)?.[1] ?? null
}

export function bestImage(images: TmImage[] | undefined): string | null {
  if (!images?.length) return null
  const candidates = images.filter(img => img.ratio === '16_9' && !img.fallback)
  const pool = candidates.length > 0 ? candidates : images
  return pool.reduce((best, img) => ((img.width ?? 0) > (best.width ?? 0) ? img : best)).url
}

const PAGE_SIZE = 200
// Ticketmaster deep paging limit: size * page must be < 1000, so max 5 pages at size=200
const MAX_PAGES = 5

export async function fetchTicketmasterEvents(apiKey: string, maxPages = MAX_PAGES): Promise<EventInsert[]> {
  const now = new Date()
  const end = new Date(now)
  end.setDate(end.getDate() + 60)

  const events: EventInsert[] = []
  const seen = new Set<string>()
  let page = 0
  let totalPages = 1

  while (page < totalPages && page < maxPages) {
    const url = new URL('https://app.ticketmaster.com/discovery/v2/events.json')
    url.searchParams.set('apikey', apiKey)
    url.searchParams.set('city', 'New York')
    url.searchParams.set('stateCode', 'NY')
    url.searchParams.set('countryCode', 'US')
    url.searchParams.set('startDateTime', now.toISOString().split('.')[0] + 'Z')
    url.searchParams.set('endDateTime', end.toISOString().split('.')[0] + 'Z')
    url.searchParams.set('size', String(PAGE_SIZE))
    url.searchParams.set('page', String(page))
    url.searchParams.set('sort', 'date,asc')

    const res = await fetch(url.toString(), { cache: 'no-store' })
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Ticketmaster API ${res.status}: ${body}`)
    }

    const data: TmResponse = await res.json()
    totalPages = Math.min(data.page.totalPages, MAX_PAGES)

    for (const item of data._embedded?.events ?? []) {
      if (seen.has(item.id)) continue
      if (item.dates.status?.code === 'canceled') continue
      if (item.dates.start.dateTBD || item.dates.start.dateTBA) continue
      seen.add(item.id)
      if (isKidFamilyEvent(item.name)) continue   // kids/family out of scope

      const venue = item._embedded?.venues?.[0]
      const date = item.dates.start.dateTime ?? `${item.dates.start.localDate}T00:00:00Z`

      const rawLat = venue?.location?.latitude
      const rawLng = venue?.location?.longitude
      const lat = rawLat ? parseFloat(rawLat) : null
      const lng = rawLng ? parseFloat(rawLng) : null
      // Non-user events must be pinnable AND land in a named neighborhood —
      // the neighborhood requirement is the Discover-eligibility gate,
      // enforced at ingest.
      if (lat === null || lng === null) continue
      const labels = await reverseGeocode(lat, lng)
      if (!labels || !labels.neighborhood) continue
      const neighborhood = labels.neighborhood

      const venueName = venue?.name ?? venue?.address?.line1 ?? ''
      events.push({
        title: item.name,
        description: '',
        date,
        venue_name: venueName,
        borough: zipToBorough(venue?.postalCode),
        cover_image_url: bestImage(item.images),
        external_url: item.url,
        external_id: item.id,
        source: 'ticketmaster' as EventSource,
        latitude: lat,
        longitude: lng,
        neighborhood,
        street_address: null,
        admission_type: 'ticket_paid',
        visibility: 'public',
        category: classifyEvent({ title: item.name, venueName, source: 'ticketmaster' }),
      })
    }

    page++
  }

  return events
}
