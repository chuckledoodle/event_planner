// Mirrors types/database.ts (kept minimal — only what Edge Functions need).

export type EventSource =
  | 'nyc_gov' | 'ticketmaster' | 'user_created' | 'atlas'
  | 'nypl' | 'bpl' | 'qpl' | 'nyhs' | 'bbg' | 'green_wood' | 'symphony_space'

export type EventAdmissionType = 'walk_in' | 'reserve' | 'ticket_paid'
export type EventVisibility = 'friends_only' | 'friends_of_friends' | 'public'

import type { EventCategory } from './event-categories.ts'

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
  admission_type: EventAdmissionType | null
  visibility: EventVisibility
  series_id?: string | null
  category?: EventCategory | null
}
