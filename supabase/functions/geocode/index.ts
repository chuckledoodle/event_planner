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

// Mapbox reverse-geocode → best-effort human place name for anywhere on
// Earth. Prefers neighborhood > locality > place from the returned context.
// Only called when our NYC polygon lookup misses.
async function mapboxReversePlaceName(lat: number, lng: number): Promise<string | null> {
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return null
  const params = new URLSearchParams({
    longitude: String(lng),
    latitude: String(lat),
    access_token: token,
    limit: '1',
    types: 'neighborhood,locality,place',
  })
  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/reverse?${params}`)
    if (!res.ok) return null
    const data = await res.json()
    const first = data?.features?.[0]
    const name = first?.properties?.name
    return typeof name === 'string' && name.length > 0 ? name : null
  } catch {
    return null
  }
}

type GeocodeSource = 'address' | 'venue-curated' | 'venue-live' | 'neighborhood' | 'reverse'

type Body = {
  street_address?: string | null
  venue_name?: string | null
  neighborhood?: string | null
  // Reverse path: caller already has exact coords (e.g. from a map long-press)
  // and just wants a neighborhood label. Bypasses the whole Mapbox chain.
  latitude?: number | null
  longitude?: number | null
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

  // Reverse-only path: caller already has coords, just wants a place label.
  // Prefer the NYC neighborhood polygon match. If none (out of NYC or in a
  // gap), fall back to Mapbox reverse-geocode for a general place name — so
  // taps in Hoboken / Rockaway / LI etc. still get *some* label.
  if (typeof body.latitude === 'number' && typeof body.longitude === 'number') {
    let nb = lookupNeighborhoodByCoords(body.latitude, body.longitude)
    let fallback: 'polygon' | 'mapbox' | 'none' = nb ? 'polygon' : 'none'
    if (!nb) {
      const mb = await mapboxReversePlaceName(body.latitude, body.longitude)
      if (mb) {
        nb = mb
        fallback = 'mapbox'
      }
    }
    log({ source: 'reverse', lat: body.latitude, lng: body.longitude, via: fallback })
    return json({
      latitude: body.latitude,
      longitude: body.longitude,
      neighborhood: nb,
      source: 'reverse' as GeocodeSource,
    })
  }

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
