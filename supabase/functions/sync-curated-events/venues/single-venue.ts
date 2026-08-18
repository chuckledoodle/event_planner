// Fixed venue records for single-location partners (Green-Wood, Brooklyn
// Botanic Garden, Symphony Space, New York Historical). Coordinates verified
// against Google Maps / the venue's own contact page; neighborhood strings
// match what Mapbox returns for the same coordinates so downstream display
// stays consistent with dynamically-geocoded events.
//
// Adapters use these directly instead of geocoding on every event, and the
// runner's ensureCoordinates() sees a fully-populated NormalizedEvent and
// short-circuits (no Mapbox call).

export type SingleVenue = {
  name: string
  street_address: string
  borough: string
  latitude: number
  longitude: number
  neighborhood: string
}

export const GREEN_WOOD: SingleVenue = {
  name: 'Green-Wood Cemetery',
  street_address: '500 25th St, Brooklyn, NY 11232',
  borough: 'Brooklyn',
  latitude: 40.6520,
  longitude: -73.9927,
  neighborhood: 'Greenwood Heights',
}

export const BROOKLYN_BOTANIC_GARDEN: SingleVenue = {
  name: 'Brooklyn Botanic Garden',
  street_address: '990 Washington Ave, Brooklyn, NY 11225',
  borough: 'Brooklyn',
  latitude: 40.6683,
  longitude: -73.9628,
  neighborhood: 'Prospect Heights',
}

export const SYMPHONY_SPACE: SingleVenue = {
  name: 'Symphony Space',
  street_address: '2537 Broadway, New York, NY 10025',
  borough: 'Manhattan',
  latitude: 40.7963,
  longitude: -73.9720,
  neighborhood: 'Upper West Side',
}

export const NEW_YORK_HISTORICAL: SingleVenue = {
  name: 'New York Historical',
  street_address: '170 Central Park West, New York, NY 10024',
  borough: 'Manhattan',
  latitude: 40.7794,
  longitude: -73.9739,
  neighborhood: 'Upper West Side',
}
