// One-off: fetches lat/lng for each name in VENUES via Mapbox Search Box.
// Run:  node --env-file=.env.local --experimental-strip-types scripts/populate-venue-coords.ts > /tmp/venues.out
// Then spot-check the "matched" comments before pasting into lib/venues.ts.
export {}

const VENUES: string[] = [
  // ── ORIGINAL POPULAR_VENUES ──
  'Madison Square Garden', 'Carnegie Hall', 'Lincoln Center', 'Beacon Theatre',
  'Radio City Music Hall', 'Terminal 5', 'Webster Hall', 'Le Poisson Rouge',
  'Racket NYC', 'Sony Hall', 'Irving Plaza', 'Bowery Ballroom', 'Mercury Lounge',
  "Arlene's Grocery",
  'Barclays Center', 'Brooklyn Steel', 'Brooklyn Bowl', 'Elsewhere',
  "Baby's All Right", 'Warsaw', 'Knockdown Center', 'Rough Trade',
  'Music Hall of Williamsburg',
  'Citi Field', 'Forest Hills Stadium',
  'Yankee Stadium',
  'Prospect Park', 'Central Park SummerStage', 'Pier 17',

  // ── MANHATTAN — MUSIC/CONCERT ──
  'Blue Note', 'Village Vanguard', 'Smalls Jazz Club', 'Birdland',
  'Rockwood Music Hall', 'Jazz at Lincoln Center', 'The Town Hall',
  'Symphony Space', 'Gramercy Theatre', 'Hammerstein Ballroom', '92NY',
  "Joe's Pub", 'Nublu', 'Drom',

  // ── MANHATTAN — COMEDY ──
  'Comedy Cellar', 'Gotham Comedy Club', 'Stand Up NY', 'Broadway Comedy Club',
  'New York Comedy Club',

  // ── MANHATTAN — THEATER ──
  'Public Theater', 'Lincoln Center Theater', 'Playwrights Horizons',
  'Cherry Lane Theatre', 'New Amsterdam Theatre', 'Winter Garden Theatre',
  'Majestic Theatre', 'Richard Rodgers Theatre',

  // ── MANHATTAN — MUSEUMS/CULTURAL ──
  'Metropolitan Museum of Art', 'Museum of Modern Art', 'Guggenheim Museum',
  'Whitney Museum', 'American Museum of Natural History', 'New Museum',
  'The Frick Collection', 'The Shed',

  // ── MANHATTAN — LANDMARKS/PARKS ──
  'Bryant Park', 'Washington Square Park', 'Union Square Park',
  'Rockefeller Center', 'The Battery',

  // ── MANHATTAN — NIGHTLIFE ──
  'Marquee New York', 'Le Bain', 'The Box', '1 OAK',

  // ── BROOKLYN — MUSIC ──
  'Brooklyn Academy of Music', 'Kings Theatre', 'Bell House', 'Union Pool',
  'Littlefield', 'Alphaville', 'Saint Vitus Bar', 'The Sultan Room', 'TV Eye',
  'Public Records', 'Good Room', 'Prospect Park Bandshell',

  // ── BROOKLYN — COMEDY/NIGHTLIFE ──
  'Union Hall', 'House of Yes', 'Mood Ring', 'Bossa Nova Civic Club',

  // ── BROOKLYN — PARKS/OUTDOOR ──
  'McCarren Park', 'Domino Park', 'Coney Island Amphitheater',
  'Brooklyn Bridge Park',

  // ── BROOKLYN — CULTURAL/THEATER ──
  'St. Ann\'s Warehouse', 'BRIC House', 'Roulette Intermedium',

  // ── BROOKLYN — SPORTS/RESTAURANTS ──
  'MCU Park', 'Threes Brewing', "Pete's Candy Store",

  // ── QUEENS ──
  'Nowadays Queens', 'Trans-Pecos', 'H0L0', 'Flushing Town Hall',
  'Kupferberg Center for the Arts',
  'Arthur Ashe Stadium', 'Louis Armstrong Stadium',
  'MoMA PS1', 'Queens Museum', 'Museum of the Moving Image', 'Noguchi Museum',
  'Astoria Park', 'Gantry Plaza State Park',

  // ── BRONX ──
  'Bronx Zoo', 'New York Botanical Garden',
  'Lehman Center for the Performing Arts', 'Bronx Museum of the Arts',
  'Wave Hill',

  // ── STATEN ISLAND ──
  'St. George Theatre', 'Snug Harbor Cultural Center',

  // ── CROSS-BOROUGH / ICONIC ──
  'Governors Island', 'Brooklyn Botanic Garden', 'Green-Wood Cemetery',

  // ── COMMUNITY / PARKS ADD-ON (50) ──
  // Manhattan parks & community
  'Riverside Park', 'High Line', 'Little Island', 'Madison Square Park',
  'Tompkins Square Park', 'Hudson River Park', 'East River Park',
  'Fort Tryon Park', 'Marcus Garvey Park', 'Carl Schurz Park',
  'Judson Memorial Church', 'Riverside Church',
  'Cathedral of St. John the Divine',

  // Brooklyn parks/beach & community
  'Fort Greene Park', 'Sunset Park', 'Herbert Von King Park',
  "Owl's Head Park", 'Coney Island Boardwalk', 'Brighton Beach',
  'Manhattan Beach Brooklyn',
  'Smorgasburg', "Sunny's Bar Red Hook", 'Barbès Brooklyn',

  // Queens parks
  'Flushing Meadows Corona Park', 'Rockaway Beach',
  'Hunters Point South Park', 'Forest Park Queens', 'Astoria Pool',

  // Bronx parks
  'Van Cortlandt Park', 'Pelham Bay Park', 'Orchard Beach Bronx',
  'Crotona Park',

  // Staten Island parks
  'Silver Lake Park Staten Island', 'Great Kills Park', 'FDR Boardwalk',

  // Libraries
  'NYPL Stephen A Schwarzman Building',
  'Schomburg Center for Research in Black Culture',
  'Brooklyn Public Library Central',
  'Queens Public Library Central',
  'Bronx Library Center',

  // Cultural institutions with community programming
  'Asia Society New York', 'Japan Society New York', 'El Museo del Barrio',
  'The Jewish Museum', 'Museum of Jewish Heritage',
  'Center for Architecture', 'National Museum of the American Indian NYC',

  // Markets
  'Chelsea Market', 'Essex Market', 'Union Square Greenmarket',
]

type LookupResult = { lat: number; lng: number; matchedName: string; place: string } | null

const NYC_BOUNDS = { minLat: 40.4774, maxLat: 40.9176, minLng: -74.2591, maxLng: -73.7002 }
function isInNYC(lat: number, lng: number): boolean {
  return lat >= NYC_BOUNDS.minLat && lat <= NYC_BOUNDS.maxLat &&
    lng >= NYC_BOUNDS.minLng && lng <= NYC_BOUNDS.maxLng
}

async function lookup(name: string): Promise<LookupResult> {
  const params = new URLSearchParams({
    q: name,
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
  if (!isInNYC(lat, lng)) return null
  return { lat, lng, matchedName: f.properties?.name ?? '?', place: f.properties?.place_formatted ?? '?' }
}

function tsEscape(s: string): string { return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") }

const successes: string[] = []
const failures: string[] = []

for (const name of VENUES) {
  const r = await lookup(name)
  if (!r) {
    failures.push(name)
    process.stderr.write(`FAIL: ${name}\n`)
    continue
  }
  const key = name.toLowerCase().trim()
  successes.push(
    `  '${tsEscape(key)}': { lat: ${r.lat}, lng: ${r.lng}, canonical: '${tsEscape(name)}' }, // ${r.matchedName} — ${r.place}`
  )
  process.stderr.write(`ok:   ${name} → ${r.matchedName} (${r.place})\n`)
  await new Promise(res => setTimeout(res, 60))
}

console.log('export type VenueCoords = { lat: number; lng: number; canonical: string }')
console.log('')
console.log('export const CURATED_VENUES: Record<string, VenueCoords> = {')
console.log(successes.join('\n'))
console.log('}')
console.log('')
console.log(`// ${successes.length} succeeded, ${failures.length} failed`)
if (failures.length) console.log(`// Failed lookups (need manual coords or drop): ${failures.join(', ')}`)
