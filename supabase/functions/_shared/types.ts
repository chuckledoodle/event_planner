// Mirrors types/database.ts (kept minimal — only what Edge Functions need).

export type EventSource = 'nyc_gov' | 'ticketmaster' | 'user_created'

export type EventInsert = {
  title: string
  description: string | null
  date: string
  venue_name: string | null
  borough: string | null
  cover_image_url: string | null
  external_url: string | null
  external_id: string | null
  source: EventSource
  latitude: number | null
  longitude: number | null
  neighborhood: string | null
  street_address: string | null
}
