// Curated NYC neighborhood metadata + Mapbox-backed geocoding helpers.
//
// Neighborhood + borough now come from Mapbox's place-hierarchy context,
// not from a custom polygon file — Mapbox covers all of NYC (and the
// surrounding NJ river cities) natively and stays maintained. The
// NEIGHBORHOODS map below is only used for (a) the mobile/web picker
// allowlist and (b) a small centroids lookup for UI fallbacks; it has
// no runtime role in the ingest geocoding path anymore.
//
// Mirror of lib/neighborhoods.ts (web) and mobile/src/lib/neighborhoods.ts
// — kept in sync manually.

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

// Derived — do not edit. Wide key type (Record<string>) because the geocode
// function indexes with an arbitrary user-supplied neighborhood string.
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

// The 5 NYC boroughs, as Mapbox spells them in `context.locality.name`.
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
  else if (place && place !== 'New York') borough = place       // JC / Hoboken / Newark

  return { neighborhood: canonicalizeNeighborhood(rawNeighborhood), borough }
}

type MapboxFeature = {
  geometry?: { coordinates?: [number, number] }
  properties?: { context?: Record<string, { name?: string }> }
}

export type ForwardResult = {
  lat: number
  lng: number
  neighborhood: string | null
  borough: string | null
}

// Venue-name-first Mapbox call — used by the create-event flow when the user
// has a name but no full address. Bias toward NYC via proximity.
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
    const { neighborhood, borough } = extractPlaceLabels(first)
    return { lat, lng, neighborhood, borough }
  } catch {
    return null
  }
}

export type VenueCandidate = ForwardResult & { name: string }

// Top Search Box hits for a venue name, with the POI name Mapbox matched so
// the caller can decide whether the hit is really that venue. Used by feeds
// that give a partner/venue name and a borough but no address (New York
// Cares): the caller enforces borough + name agreement, because a bare
// venue-name search happily returns a same-named org in another state or
// the wrong branch of a library system. NYC-bbox filtered like the rest.
export async function forwardVenueCandidates(venueName: string, limit = 3): Promise<VenueCandidate[]> {
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return []

  const params = new URLSearchParams({
    q: venueName,
    access_token: token,
    country: 'us',
    proximity: '-74.0060,40.7128',
    limit: String(limit),
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/searchbox/v1/forward?${params}`)
    if (!res.ok) return []
    const data = await res.json()
    const features = (data?.features ?? []) as { geometry?: { coordinates?: [number, number] }; properties?: { name?: string } }[]
    const out: VenueCandidate[] = []
    for (const f of features) {
      const c = f.geometry?.coordinates
      if (!c || !isInNYC(c[1], c[0])) continue
      out.push({ lat: c[1], lng: c[0], name: f.properties?.name ?? '', ...extractPlaceLabels(f) })
    }
    return out
  } catch {
    return []
  }
}

// When `borough` is provided (NYC events API, seed.json) it goes into the
// query text as a bias AND decides which of Mapbox's top hits we keep (see
// below). Results are hard-limited to the wide NYC/NJ bbox.
export async function forwardGeocode(address: string, borough?: string): Promise<ForwardResult | null> {
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return null

  // Only a real borough is a usable hint; seed.json also carries 'citywide'.
  // Callers with just an address string (user-created events, pasted text)
  // usually still name the borough in it, so read it from there. Postal
  // "New York, NY" or a 100xx-102xx ZIP means Manhattan; the other boroughs
  // are always written out.
  const wantedBorough =
    (borough && NYC_BOROUGHS.has(borough) ? borough : null) ??
    [...NYC_BOROUGHS].find((b) => new RegExp(`\\b${b}\\b`, 'i').test(address)) ??
    (/\bNew York,?\s+NY\b/i.test(address) || /\b10[0-2]\d\d\b/.test(address) ? 'Manhattan' : null)
  const locationHint = wantedBorough ? `${wantedBorough}, NY` : 'New York City'
  const params = new URLSearchParams({
    q: `${address}, ${locationHint}`,
    access_token: token,
    country: 'us',
    proximity: '-74.0060,40.7128',
    // Hard filter to the NYC box: "42nd St & 6th Ave" once resolved to
    // North Dakota. Same box isInNYC checks, so nothing outside can return.
    bbox: `${NYC_BOUNDS.minLng},${NYC_BOUNDS.minLat},${NYC_BOUNDS.maxLng},${NYC_BOUNDS.maxLat}`,
    limit: '5',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`)
    if (!res.ok) return null
    const data = await res.json()
    const features = ((data?.features ?? []) as MapboxFeature[]).filter((f) => {
      const c = f.geometry?.coordinates
      return !!c && isInNYC(c[1], c[0])
    })
    // Brooklyn duplicates Manhattan's numbered E/W streets, and Mapbox ranks
    // Brooklyn's "2 East 91st Street" above Manhattan's even for a
    // "…, Manhattan, NY" query (Cooper Hewitt rendered in East Flatbush,
    // 2026-09-14). When the caller names a borough, take the first hit whose
    // locality is that borough; otherwise Mapbox's top NYC hit.
    const first = features[0]
    const inBorough = wantedBorough
      ? features.find((f) => f.properties?.context?.locality?.name === wantedBorough)
      : undefined
    const pick = inBorough ?? first
    if (!pick?.geometry?.coordinates) return null
    const [lng, lat] = pick.geometry.coordinates
    const labels = extractPlaceLabels(pick)
    return { lat, lng, ...labels }
  } catch {
    return null
  }
}

// Called when we already have coords (e.g. Ticketmaster provides them) and
// need the neighborhood + borough labels attached. Same NYC-bbox check as
// the forward path so bad upstream coords are rejected before we spend
// downstream cycles on them.
export async function reverseGeocode(lat: number, lng: number): Promise<{
  neighborhood: string | null
  borough: string | null
} | null> {
  if (!isInNYC(lat, lng)) return null
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return null

  const params = new URLSearchParams({
    longitude: String(lng),
    latitude: String(lat),
    access_token: token,
    limit: '1',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/reverse?${params}`)
    if (!res.ok) return null
    const data = await res.json()
    const first = data?.features?.[0]
    if (!first) return null
    return extractPlaceLabels(first)
  } catch {
    return null
  }
}
