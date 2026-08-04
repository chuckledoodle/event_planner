// Unified geocoding chain for user-created events. Runs the same fallback
// order as the web createUserEvent action so mobile can create events with
// parity:
//   1. street_address → Mapbox forward geocode
//   2. venue_name → curated venue lookup (avoids ambiguous same-name matches)
//   3. venue_name → live Mapbox venue POI search
//   4. neighborhood → hardcoded centroid
// Returns coords + resolved neighborhood + which step produced them, or
// { error } when nothing matched.

import { forwardGeocode, forwardVenueLookup, lookupNeighborhoodByCoords } from '../_shared/neighborhoods.ts'
import { lookupCuratedVenue } from '../_shared/venues.ts'
import { NEIGHBORHOOD_CENTROIDS } from '../_shared/centroids.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type GeocodeSource = 'address' | 'venue-curated' | 'venue-live' | 'neighborhood'

type Body = {
  street_address?: string | null
  venue_name?: string | null
  neighborhood?: string | null
}

function log(payload: Record<string, unknown>) {
  console.log('[geocode]', JSON.stringify(payload))
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const streetAddress = body.street_address?.trim() || null
  const venueName = body.venue_name?.trim() || null
  let neighborhood = body.neighborhood?.trim() || null

  let latitude: number | null = null
  let longitude: number | null = null
  let source: GeocodeSource | 'none' = 'none'

  if (streetAddress) {
    const geo = await forwardGeocode(streetAddress)
    if (geo) {
      latitude = geo.lat
      longitude = geo.lng
      source = 'address'
      if (!neighborhood && geo.neighborhood) neighborhood = geo.neighborhood
    }
  }

  if (latitude === null && venueName) {
    const curated = lookupCuratedVenue(venueName)
    if (curated) {
      latitude = curated.lat
      longitude = curated.lng
      source = 'venue-curated'
      if (!neighborhood) neighborhood = lookupNeighborhoodByCoords(curated.lat, curated.lng)
    }
  }

  if (latitude === null && venueName) {
    const geo = await forwardVenueLookup(venueName)
    if (geo) {
      latitude = geo.lat
      longitude = geo.lng
      source = 'venue-live'
      if (!neighborhood && geo.neighborhood) neighborhood = geo.neighborhood
    }
  }

  if (latitude === null && neighborhood) {
    const centroid = NEIGHBORHOOD_CENTROIDS[neighborhood]
    if (centroid) {
      latitude = centroid.lat
      longitude = centroid.lng
      source = 'neighborhood'
    }
  }

  log({ source, hasAddress: !!streetAddress, hasVenue: !!venueName, hasNeighborhood: !!neighborhood })

  if (latitude === null || longitude === null) {
    return json({
      error: "We couldn't place this event on the map. Add a street address or pick a neighborhood so it can appear for your friends.",
    })
  }

  return json({ latitude, longitude, neighborhood, source })
})
