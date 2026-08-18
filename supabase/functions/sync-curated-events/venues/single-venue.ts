// Fixed venue records for single-location partners (Green-Wood, Brooklyn
// Botanic Garden, Symphony Space, New York Historical). Coordinates verified
// against Google Maps / the venue's own contact page.
//
// Adapters use these directly instead of geocoding on every event, and the
// runner's ensureCoordinates() sees a fully-populated NormalizedEvent and
// short-circuits.

import { lookupNeighborhoodByCoords } from '../../_shared/neighborhoods.ts'

export type SingleVenue = {
  name: string
  street_address: string
  borough: string
  latitude: number
  longitude: number
  neighborhood: string | null
}

function fill(v: Omit<SingleVenue, 'neighborhood'>): SingleVenue {
  return { ...v, neighborhood: lookupNeighborhoodByCoords(v.latitude, v.longitude) }
}

export const GREEN_WOOD = fill({
  name: 'Green-Wood Cemetery',
  street_address: '500 25th St, Brooklyn, NY 11232',
  borough: 'Brooklyn',
  latitude: 40.6520,
  longitude: -73.9927,
})

export const BROOKLYN_BOTANIC_GARDEN = fill({
  name: 'Brooklyn Botanic Garden',
  street_address: '990 Washington Ave, Brooklyn, NY 11225',
  borough: 'Brooklyn',
  latitude: 40.6683,
  longitude: -73.9628,
})

export const SYMPHONY_SPACE = fill({
  name: 'Symphony Space',
  street_address: '2537 Broadway, New York, NY 10025',
  borough: 'Manhattan',
  latitude: 40.7963,
  longitude: -73.9720,
})

export const NEW_YORK_HISTORICAL = fill({
  name: 'New York Historical',
  street_address: '170 Central Park West, New York, NY 10024',
  borough: 'Manhattan',
  latitude: 40.7794,
  longitude: -73.9739,
})
