export type EventSource =
  | 'nyc_gov' | 'ticketmaster' | 'user_created' | 'atlas'
  | 'nypl' | 'bpl' | 'qpl' | 'nyhs' | 'bbg' | 'green_wood' | 'symphony_space'
  | 'tiny_cupboard' | 'brooklyn_comedy_collective' | 'ucb' | 'xanadu'
  | 'house_of_yes' | 'littlefield' | 'secret_science_club' | 'freddys'
  | 'other_half' | 'threes' | 'bohemian_hall' | 'barbes' | 'viewcy' | 'screen_slate'
  | 'nyc_parks' | 'new_york_cares'

export type EventCategory =
  | 'music' | 'nightlife' | 'comedy' | 'theater' | 'film' | 'art'
  | 'sports' | 'wellness' | 'talk' | 'community' | 'outdoors'
  | 'market' | 'volunteer'

export type Series = {
  id: string
  name: string
  description: string | null
  cadence: string | null
  venue_name: string | null
  cover_image_url: string | null
  created_by: string | null
  created_at: string
  slug: string | null
}

export type User = {
  id: string
  email: string
  name: string
  bio: string | null
  profile_photo_url: string | null
  is_bridge: boolean
  is_discoverable: boolean
  created_at: string
}

export type Friendship = {
  id: string
  requester_id: string
  addressee_id: string
  status: 'pending' | 'accepted'
  created_at: string
  accepted_at: string | null
}

export type InviteLink = {
  id: string
  user_id: string
  token: string
  created_at: string
}

export type EventAdmissionType = 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door'
export type EventVisibility = 'friends_only' | 'friends_of_friends' | 'public'

export type Event = {
  id: string
  title: string
  description: string | null
  date: string
  venue_name: string | null
  borough: string | null
  cover_image_url: string | null
  external_url: string | null
  source: EventSource
  external_id: string | null
  created_by: string | null
  created_at: string
  latitude: number | null
  longitude: number | null
  neighborhood: string | null
  street_address: string | null
  series_id: string | null
  admission_type: EventAdmissionType | null
  visibility: EventVisibility
  category: EventCategory | null
}

export type EventInterest = {
  id: string
  user_id: string
  event_id: string
  status: 'going' | 'interested'
  created_at: string
}
