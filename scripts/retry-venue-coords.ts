// Retry failed lookups with disambiguated queries. Keeps the original canonical
// name for display; only the search query changes.
// Run: node --env-file=.env.local --experimental-strip-types scripts/retry-venue-coords.ts
export {}

const RETRIES: { canonical: string; query: string }[] = [
  { canonical: 'Le Poisson Rouge',      query: 'Le Poisson Rouge Bleecker Street Manhattan' },
  { canonical: 'Warsaw',                query: 'Warsaw Greenpoint Brooklyn venue' },
  { canonical: 'Prospect Park',         query: 'Prospect Park Brooklyn' },
  { canonical: 'Rockwood Music Hall',   query: 'Rockwood Music Hall Allen Street Manhattan' },
  { canonical: 'Jazz at Lincoln Center',query: 'Jazz at Lincoln Center Columbus Circle Manhattan' },
  { canonical: 'Symphony Space',        query: 'Symphony Space Broadway Manhattan' },
  { canonical: 'Drom',                  query: 'Drom Avenue A Manhattan' },
  { canonical: 'The Box',               query: 'The Box Chrystie Street Manhattan' },
  { canonical: '1 OAK',                 query: '1 OAK Nightclub West 17th Street Manhattan' },
  { canonical: 'Saint Vitus Bar',       query: 'Saint Vitus Bar Manhattan Avenue Greenpoint Brooklyn' },
  { canonical: 'BRIC House',            query: 'BRIC House Fulton Street Brooklyn' },
  { canonical: 'MCU Park',              query: 'MCU Park Coney Island Brooklyn' },
  { canonical: 'Astoria Pool',          query: 'Astoria Park Pool Queens' },
]

const NYC_BOUNDS = { minLat: 40.4774, maxLat: 40.9176, minLng: -74.2591, maxLng: -73.7002 }
function isInNYC(lat: number, lng: number): boolean {
  return lat >= NYC_BOUNDS.minLat && lat <= NYC_BOUNDS.maxLat &&
    lng >= NYC_BOUNDS.minLng && lng <= NYC_BOUNDS.maxLng
}

async function lookup(q: string) {
  const params = new URLSearchParams({
    q,
    access_token: process.env.MAPBOX_ACCESS_TOKEN ?? '',
    proximity: '-74.0060,40.7128',
    limit: '1',
  })
  const res = await fetch(`https://api.mapbox.com/search/searchbox/v1/forward?${params}`)
  if (!res.ok) return null
  const data = await res.json() as { features?: { geometry?: { coordinates?: [number, number] }; properties?: { name?: string; place_formatted?: string } }[] }
  const f = data.features?.[0]
  if (!f?.geometry?.coordinates) return null
  const [lng, lat] = f.geometry.coordinates
  return { lat, lng, matchedName: f.properties?.name ?? '?', place: f.properties?.place_formatted ?? '?', inNYC: isInNYC(lat, lng) }
}

function tsEscape(s: string): string { return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") }

for (const { canonical, query } of RETRIES) {
  const r = await lookup(query)
  if (!r) {
    process.stderr.write(`FAIL: ${canonical} (query: "${query}")\n`)
    continue
  }
  const flag = r.inNYC ? 'ok:  ' : 'OUT: '
  const key = canonical.toLowerCase().trim()
  console.log(
    `  '${tsEscape(key)}': { lat: ${r.lat}, lng: ${r.lng}, canonical: '${tsEscape(canonical)}' }, // ${flag} ${r.matchedName} — ${r.place}`
  )
  await new Promise(res => setTimeout(res, 60))
}
