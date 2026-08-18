// Curated NYC neighborhood metadata + Mapbox-backed geocoding helpers.
//
// Neighborhood + borough now come from Mapbox's place-hierarchy context,
// not from a custom polygon file — Mapbox covers all of NYC (and the
// surrounding NJ river cities) natively and stays maintained. The
// NEIGHBORHOODS map below is only used for (a) the picker allowlist and
// (b) a small centroids lookup for UI fallbacks; it has no runtime role
// in the geocoding path anymore.
//
// Mirror of supabase/functions/_shared/neighborhoods.ts (edge) and
// mobile/src/lib/neighborhoods.ts — kept in sync manually.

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

// Mapbox occasionally returns neighborhood names in a slightly different
// form than our curated list. Keep this table small — only add entries when
// we actually see a mismatch in the wild.
const NEIGHBORHOOD_CANONICAL: Record<string, string> = {
  'Bedford Stuyvesant': 'Bedford-Stuyvesant',
  'Dumbo':              'DUMBO',
}

function canonicalizeNeighborhood(name: string | null | undefined): string | null {
  if (!name) return null
  return NEIGHBORHOOD_CANONICAL[name] ?? name
}

// Deliberately broader than the 5 boroughs — includes the near-Hudson NJ
// (Jersey City, Hoboken, Weehawken, Union City, Newark) and a slice of
// Yonkers / Nassau County. Anything outside this box is treated as a bad
// geocode and rejected.
const NYC_BOUNDS = { minLat: 40.45, maxLat: 40.95, minLng: -74.35, maxLng: -73.65 }

function isInNYC(lat: number, lng: number): boolean {
  return lat >= NYC_BOUNDS.minLat && lat <= NYC_BOUNDS.maxLat &&
    lng >= NYC_BOUNDS.minLng && lng <= NYC_BOUNDS.maxLng
}

const NYC_BOROUGHS = new Set<string>(['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'])

// Pull neighborhood + borough out of a Mapbox v6 feature. Borough falls back
// to the city name for the NJ cities across the Hudson (Jersey City,
// Hoboken, Newark, etc.) — they don't have a NYC-borough equivalent but the
// app treats "borough" as coarse geographic region and those names read fine.
function extractPlaceLabels(feature: unknown): { neighborhood: string | null; borough: string | null } {
  const ctx = (feature as { properties?: { context?: Record<string, { name?: string }> } })?.properties?.context ?? {}
  const rawNeighborhood = ctx.neighborhood?.name ?? null
  const locality = ctx.locality?.name ?? null
  const place = ctx.place?.name ?? null

  let borough: string | null = null
  if (locality && NYC_BOROUGHS.has(locality)) borough = locality
  else if (place && place !== 'New York') borough = place

  return { neighborhood: canonicalizeNeighborhood(rawNeighborhood), borough }
}

export type ForwardResult = {
  lat: number
  lng: number
  neighborhood: string | null
  borough: string | null
}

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
    if (!isInNYC(lat, lng)) return null
    const labels = extractPlaceLabels(first)
    return { lat, lng, ...labels }
  } catch {
    return null
  }
}

// POI lookup via Mapbox Search Box API. Returns coordinates + labels when
// the match falls inside the wide NYC bbox — for user-created event
// placement fallback when the user gave a venue name but no address
// (e.g., "Madison Square Garden").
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
    const labels = extractPlaceLabels(first)
    return { lat, lng, ...labels }
  } catch {
    return null
  }
}

// Given known coords, get the place labels. Same NYC-bbox check as forward.
export async function reverseGeocode(lat: number, lng: number): Promise<{
  neighborhood: string | null
  borough: string | null
} | null> {
  if (!isInNYC(lat, lng)) return null
  const token = process.env.MAPBOX_ACCESS_TOKEN
  if (!token) return null

  const params = new URLSearchParams({
    longitude: String(lng),
    latitude: String(lat),
    access_token: token,
    limit: '1',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/reverse?${params}`, {
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data = await res.json()
    const first = data?.features?.[0]
    if (!first) return null
    return extractPlaceLabels(first)
  } catch {
    return null
  }
}
