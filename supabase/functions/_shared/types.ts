// Mirrors types/database.ts (kept minimal — only what Edge Functions need).

export type EventSource =
  | 'nyc_gov' | 'ticketmaster' | 'user_created' | 'atlas'
  | 'nypl' | 'bpl' | 'qpl' | 'nyhs' | 'bbg' | 'green_wood' | 'symphony_space'
  | 'tiny_cupboard' | 'brooklyn_comedy_collective' | 'ucb' | 'xanadu'
  | 'house_of_yes' | 'littlefield' | 'secret_science_club' | 'freddys'
  | 'other_half' | 'threes' | 'bohemian_hall' | 'barbes' | 'viewcy' | 'screen_slate'
  | 'nyc_parks' | 'elsewhere' | 'public_records'
  | 'new_york_cares'

export type EventAdmissionType = 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door'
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
  // Lifecycle (feed syncs only): stamped on every upsert; set when the feed
  // reports the event cancelled. See migration 20260908200000.
  last_seen_at?: string
  cancelled_at?: string | null
}
