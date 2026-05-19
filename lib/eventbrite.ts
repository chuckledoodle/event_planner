const BASE_URL = 'https://www.eventbriteapi.com/v3'

type EventbriteVenue = {
  name: string
  address: { localized_address_display: string }
}

type EventbriteEvent = {
  id: string
  name: { text: string }
  description: { text: string | null } | null
  start: { utc: string }
  url: string
  logo: { original: { url: string } } | null
  venue: EventbriteVenue | null
}

type EventbriteResponse = {
  events?: EventbriteEvent[]
}

export async function fetchEventbriteEvents(borough: string): Promise<EventbriteEvent[]> {
  const token = process.env.EVENTBRITE_API_KEY
  if (!token) return []

  const params = new URLSearchParams({
    'location.address': `${borough}, New York, NY`,
    'location.within': '10mi',
    expand: 'venue,logo',
    time_filter: 'current_future',
    page_size: '20',
  })

  const res = await fetch(`${BASE_URL}/events/search/?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    next: { revalidate: 1800 },
  })

  if (!res.ok) return []

  const data: EventbriteResponse = await res.json()
  return data.events ?? []
}

export function mapEventbriteToSupabase(event: EventbriteEvent, borough: string) {
  return {
    title: event.name.text,
    description: event.description?.text?.slice(0, 1000) ?? '',
    date: event.start.utc,
    venue_name: event.venue?.name ?? 'TBD',
    borough,
    cover_image_url: event.logo?.original?.url ?? null,
    external_url: event.url,
    source: 'eventbrite',
    external_id: event.id,
  }
}
