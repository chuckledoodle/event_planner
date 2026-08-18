// Unified geocoding chain for user-created events. Runs the same fallback
// order as the web createUserEvent action so mobile can create events with
// parity:
//   1. street_address → Mapbox forward geocode
//   2. venue_name → curated venue lookup (avoids ambiguous same-name matches)
//   3. venue_name → live Mapbox venue POI search
//   4. neighborhood → hardcoded centroid
// Returns coords + resolved neighborhood + which step produced them, or
// { error } when nothing matched.

import { forwardGeocode, forwardVenueLookup, reverseGeocode, NEIGHBORHOOD_CENTROIDS } from '../_shared/neighborhoods.ts'
import { lookupCuratedVenue } from '../_shared/venues.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Best-effort human place name for anywhere on Earth. Used as the last
// fallback when the NYC/NJ-scoped reverseGeocode returns null (e.g. a user
// dropped a pin far outside the region). Prefers neighborhood > locality >
// place from the returned context.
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
  // Mapbox reverse-geocode gives us a neighborhood for anywhere inside the
  // NYC/NJ bbox. Outside that, fall back to a global place-name lookup so
  // taps in LA / far LI / etc. still get *some* label.
  if (typeof body.latitude === 'number' && typeof body.longitude === 'number') {
    const labels = await reverseGeocode(body.latitude, body.longitude)
    let nb = labels?.neighborhood ?? null
    let via: 'nyc' | 'global' | 'none' = nb ? 'nyc' : 'none'
    if (!nb) {
      const mb = await mapboxReversePlaceName(body.latitude, body.longitude)
      if (mb) {
        nb = mb
        via = 'global'
      }
    }
    log({ source: 'reverse', lat: body.latitude, lng: body.longitude, via })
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
      if (!neighborhood) {
        const labels = await reverseGeocode(curated.lat, curated.lng)
        neighborhood = labels?.neighborhood ?? null
      }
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
