import pointInPolygon from 'npm:point-in-polygon@1'
import geoData from './nyc-neighborhoods.json' with { type: 'json' }

type PolygonFeature = {
  type: 'Feature'
  properties: { canonical_name: string; nta_name: string; boro_name: string }
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] }
}

const FEATURES = (geoData as { features: PolygonFeature[] }).features

export function lookupNeighborhoodByCoords(lat: number, lng: number): string | null {
  return lookupFeatureByCoords(lat, lng)?.canonical_name ?? null
}

export function lookupBoroughByCoords(lat: number, lng: number): string | null {
  return lookupFeatureByCoords(lat, lng)?.boro_name ?? null
}

function lookupFeatureByCoords(lat: number, lng: number): PolygonFeature['properties'] | null {
  const point: [number, number] = [lng, lat]
  for (const feature of FEATURES) {
    if (feature.geometry.type === 'MultiPolygon') {
      for (const polygon of feature.geometry.coordinates) {
        if (pointInPolygon(point, polygon[0])) return feature.properties
      }
    } else {
      if (pointInPolygon(point, feature.geometry.coordinates[0])) {
        return feature.properties
      }
    }
  }
  return null
}

export type ForwardResult = { lat: number; lng: number; neighborhood: string | null }

// NYC bbox — filters out POI matches Mapbox returns for same-named venues in
// other cities (e.g., "The Loft" in Chicago).
const NYC_BOUNDS = { minLat: 40.4774, maxLat: 40.9176, minLng: -74.2591, maxLng: -73.7002 }
function isInNYC(lat: number, lng: number): boolean {
  return lat >= NYC_BOUNDS.minLat && lat <= NYC_BOUNDS.maxLat &&
    lng >= NYC_BOUNDS.minLng && lng <= NYC_BOUNDS.maxLng
}

export async function forwardVenueLookup(venueName: string): Promise<ForwardResult | null> {
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return null

  const params = new URLSearchParams({
    q: venueName,
    access_token: token,
    proximity: '-74.0060,40.7128',
    limit: '1',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/searchbox/v1/forward?${params}`)
    if (!res.ok) return null
    const data = await res.json()
    const first = data?.features?.[0]
    if (!first?.geometry?.coordinates) return null
    const [lng, lat] = first.geometry.coordinates as [number, number]
    if (!isInNYC(lat, lng)) return null
    return { lat, lng, neighborhood: lookupNeighborhoodByCoords(lat, lng) }
  } catch {
    return null
  }
}

// When `borough` is provided (e.g. from the NYC events API), we:
//   1. Include it in the query text so Mapbox biases toward that borough, and
//   2. Reject any result whose polygon-derived borough disagrees.
// This prevents e.g. a Manhattan address geocoding to a same-named street in
// Brooklyn (High Line → Park Slope 13th St).
export async function forwardGeocode(address: string, borough?: string): Promise<ForwardResult | null> {
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return null

  const locationHint = borough ? `${borough}, NY` : 'New York City'
  const params = new URLSearchParams({
    q: `${address}, ${locationHint}`,
    access_token: token,
    country: 'us',
    proximity: '-74.0060,40.7128',
    limit: '1',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`)
    if (!res.ok) return null
    const data = await res.json()
    const first = data?.features?.[0]
    if (!first?.geometry?.coordinates) return null
    const [lng, lat] = first.geometry.coordinates as [number, number]
    if (borough) {
      const resolvedBorough = lookupBoroughByCoords(lat, lng)
      if (resolvedBorough && resolvedBorough !== borough) return null
    }
    return { lat, lng, neighborhood: lookupNeighborhoodByCoords(lat, lng) }
  } catch {
    return null
  }
}
