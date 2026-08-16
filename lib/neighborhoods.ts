import pointInPolygon from 'point-in-polygon'
import geoData from '@/lib/data/nyc-neighborhoods.json'

// Single source of truth for the app's curated NYC neighborhood list.
// Everything else — the picker allowlist, the centroid fallback in the
// geocode chain — derives from this so the two can never drift. Adding a
// neighborhood is one entry; removing one is one deletion.
//
// Ordering here is the picker display order (Manhattan → Brooklyn → Queens
// → Bronx → Staten Island). JS preserves insertion order for string keys,
// so `Object.keys(NEIGHBORHOODS)` gives that order back.
type Borough = 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island'
type NeighborhoodMeta = { borough: Borough; lat: number; lng: number }

export const NEIGHBORHOODS = {
  // Manhattan
  'Financial District':  { borough: 'Manhattan',      lat: 40.7075, lng: -74.0113 },
  'Tribeca':             { borough: 'Manhattan',      lat: 40.7163, lng: -74.0086 },
  'SoHo':                { borough: 'Manhattan',      lat: 40.7234, lng: -74.0030 },
  'NoHo':                { borough: 'Manhattan',      lat: 40.7279, lng: -73.9940 },
  'Nolita':              { borough: 'Manhattan',      lat: 40.7238, lng: -73.9965 },
  'Chinatown':           { borough: 'Manhattan',      lat: 40.7158, lng: -73.9970 },
  'Lower East Side':     { borough: 'Manhattan',      lat: 40.7150, lng: -73.9850 },
  'East Village':        { borough: 'Manhattan',      lat: 40.7265, lng: -73.9815 },
  'West Village':        { borough: 'Manhattan',      lat: 40.7337, lng: -74.0060 },
  'Greenwich Village':   { borough: 'Manhattan',      lat: 40.7307, lng: -74.0000 },
  'Chelsea':             { borough: 'Manhattan',      lat: 40.7465, lng: -74.0014 },
  'Flatiron District':   { borough: 'Manhattan',      lat: 40.7410, lng: -73.9897 },
  'Gramercy':            { borough: 'Manhattan',      lat: 40.7379, lng: -73.9842 },
  'Murray Hill':         { borough: 'Manhattan',      lat: 40.7479, lng: -73.9763 },
  "Hell's Kitchen":      { borough: 'Manhattan',      lat: 40.7600, lng: -73.9932 },
  'Midtown':             { borough: 'Manhattan',      lat: 40.7549, lng: -73.9840 },
  'Upper East Side':     { borough: 'Manhattan',      lat: 40.7736, lng: -73.9566 },
  'Upper West Side':     { borough: 'Manhattan',      lat: 40.7870, lng: -73.9754 },
  'Morningside Heights': { borough: 'Manhattan',      lat: 40.8090, lng: -73.9631 },
  'Harlem':              { borough: 'Manhattan',      lat: 40.8116, lng: -73.9465 },
  'East Harlem':         { borough: 'Manhattan',      lat: 40.7957, lng: -73.9378 },
  'Washington Heights':  { borough: 'Manhattan',      lat: 40.8448, lng: -73.9392 },
  'Inwood':              { borough: 'Manhattan',      lat: 40.8677, lng: -73.9212 },
  // Brooklyn
  'Brooklyn Heights':    { borough: 'Brooklyn',       lat: 40.6960, lng: -73.9930 },
  'DUMBO':               { borough: 'Brooklyn',       lat: 40.7033, lng: -73.9880 },
  'Fort Greene':         { borough: 'Brooklyn',       lat: 40.6893, lng: -73.9738 },
  'Clinton Hill':        { borough: 'Brooklyn',       lat: 40.6885, lng: -73.9660 },
  'Carroll Gardens':     { borough: 'Brooklyn',       lat: 40.6796, lng: -73.9989 },
  'Park Slope':          { borough: 'Brooklyn',       lat: 40.6681, lng: -73.9800 },
  'Prospect Heights':    { borough: 'Brooklyn',       lat: 40.6773, lng: -73.9682 },
  'Crown Heights':       { borough: 'Brooklyn',       lat: 40.6694, lng: -73.9422 },
  'Greenpoint':          { borough: 'Brooklyn',       lat: 40.7242, lng: -73.9519 },
  'Williamsburg':        { borough: 'Brooklyn',       lat: 40.7081, lng: -73.9571 },
  'Bushwick':            { borough: 'Brooklyn',       lat: 40.6944, lng: -73.9213 },
  'Bedford-Stuyvesant':  { borough: 'Brooklyn',       lat: 40.6872, lng: -73.9418 },
  'Sunset Park':         { borough: 'Brooklyn',       lat: 40.6553, lng: -74.0093 },
  // Queens
  'Long Island City':    { borough: 'Queens',         lat: 40.7448, lng: -73.9488 },
  'Astoria':             { borough: 'Queens',         lat: 40.7721, lng: -73.9302 },
  'Sunnyside':           { borough: 'Queens',         lat: 40.7433, lng: -73.9196 },
  'Jackson Heights':     { borough: 'Queens',         lat: 40.7557, lng: -73.8831 },
  'Flushing':            { borough: 'Queens',         lat: 40.7648, lng: -73.8331 },
  'Ridgewood':           { borough: 'Queens',         lat: 40.7085, lng: -73.9080 },
  'Forest Hills':        { borough: 'Queens',         lat: 40.7181, lng: -73.8455 },
  // Bronx
  'Mott Haven':          { borough: 'Bronx',          lat: 40.8115, lng: -73.9192 },
  'Belmont':             { borough: 'Bronx',          lat: 40.8531, lng: -73.8879 },
  // Staten Island
  'St. George':          { borough: 'Staten Island',  lat: 40.6440, lng: -74.0776 },
} as const satisfies Record<string, NeighborhoodMeta>

export type Neighborhood = keyof typeof NEIGHBORHOODS

export const APPROVED_NEIGHBORHOODS: readonly Neighborhood[] =
  Object.keys(NEIGHBORHOODS) as Neighborhood[]

// Derived — do not edit. Typed as Record<string, …> (not Record<Neighborhood>)
// because the primary caller is the geocode chain, which indexes with a
// user-typed neighborhood string; the narrow key would break at that boundary.
export const NEIGHBORHOOD_CENTROIDS: Record<string, { lat: number; lng: number }> =
  Object.fromEntries(
    Object.entries(NEIGHBORHOODS).map(([name, m]) => [name, { lat: m.lat, lng: m.lng }]),
  )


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

type ForwardResult = { lat: number; lng: number; neighborhood: string | null }

// When `borough` is provided (e.g. from the NYC events API), we:
//   1. Include it in the query text so Mapbox biases toward that borough, and
//   2. Reject any result whose polygon-derived borough disagrees.
// This prevents e.g. a Manhattan address geocoding to a same-named street in
// Brooklyn (High Line → Park Slope 13th St).
export async function forwardGeocode(address: string, borough?: string): Promise<ForwardResult | null> {
  const token = process.env.MAPBOX_ACCESS_TOKEN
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
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`, {
      cache: 'no-store',
    })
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

// NYC bounding box — filters out POI matches that Mapbox returns for
// same-named venues in other cities (e.g., "The Loft" in Chicago).
const NYC_BOUNDS = { minLat: 40.4774, maxLat: 40.9176, minLng: -74.2591, maxLng: -73.7002 }

function isInNYC(lat: number, lng: number): boolean {
  return lat >= NYC_BOUNDS.minLat && lat <= NYC_BOUNDS.maxLat &&
    lng >= NYC_BOUNDS.minLng && lng <= NYC_BOUNDS.maxLng
}

// POI lookup via Mapbox Search Box API. Returns coordinates only when the
// match falls inside NYC — for user-created event placement fallback when the
// user gave a venue name but no address (e.g., "Madison Square Garden").
export async function forwardVenueLookup(venueName: string): Promise<ForwardResult | null> {
  const token = process.env.MAPBOX_ACCESS_TOKEN
  if (!token) return null

  const params = new URLSearchParams({
    q: venueName,
    access_token: token,
    proximity: '-74.0060,40.7128',
    limit: '1',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/searchbox/v1/forward?${params}`, {
      cache: 'no-store',
    })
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
