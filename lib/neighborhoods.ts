export const APPROVED_NEIGHBORHOODS = [
  // Manhattan
  'Financial District',
  'Tribeca',
  'SoHo',
  'NoHo',
  'Nolita',
  'Lower East Side',
  'East Village',
  'West Village',
  'Greenwich Village',
  'Chelsea',
  'Flatiron District',
  'Gramercy',
  'Murray Hill',
  "Hell's Kitchen",
  'Midtown',
  'Upper East Side',
  'Upper West Side',
  'Harlem',
  'East Harlem',
  'Washington Heights',
  // Brooklyn
  'Williamsburg',
  'Bushwick',
  'DUMBO',
  'Greenpoint',
  'Park Slope',
  'Bedford-Stuyvesant',
  // Queens
  'Astoria',
  'Long Island City',
] as const

export type Neighborhood = (typeof APPROVED_NEIGHBORHOODS)[number]

const ALIASES: Record<string, string> = {
  // Manhattan
  'financial district': 'Financial District',
  'fidi': 'Financial District',
  'tribeca': 'Tribeca',
  'soho': 'SoHo',
  'noho': 'NoHo',
  'nolita': 'Nolita',
  'lower east side': 'Lower East Side',
  'les': 'Lower East Side',
  'east village': 'East Village',
  'west village': 'West Village',
  'greenwich village': 'Greenwich Village',
  'chelsea': 'Chelsea',
  'flatiron': 'Flatiron District',
  'flatiron district': 'Flatiron District',
  'gramercy': 'Gramercy',
  'gramercy park': 'Gramercy',
  'murray hill': 'Murray Hill',
  "hell's kitchen": "Hell's Kitchen",
  'hells kitchen': "Hell's Kitchen",
  'clinton': "Hell's Kitchen",
  'midtown': 'Midtown',
  'midtown east': 'Midtown',
  'midtown west': 'Midtown',
  'midtown manhattan': 'Midtown',
  'upper east side': 'Upper East Side',
  'upper west side': 'Upper West Side',
  'harlem': 'Harlem',
  'east harlem': 'East Harlem',
  'el barrio': 'East Harlem',
  'washington heights': 'Washington Heights',
  'inwood': 'Washington Heights',
  // Brooklyn
  'williamsburg': 'Williamsburg',
  'bushwick': 'Bushwick',
  'dumbo': 'DUMBO',
  'down under the manhattan bridge overpass': 'DUMBO',
  'greenpoint': 'Greenpoint',
  'park slope': 'Park Slope',
  'bedford-stuyvesant': 'Bedford-Stuyvesant',
  'bedford stuyvesant': 'Bedford-Stuyvesant',
  'bed-stuy': 'Bedford-Stuyvesant',
  'bed stuy': 'Bedford-Stuyvesant',
  // Queens
  'astoria': 'Astoria',
  'long island city': 'Long Island City',
  'lic': 'Long Island City',
}

export function normalizeNeighborhood(raw: string | null | undefined): string | null {
  if (!raw) return null
  const key = raw.toLowerCase().trim()
  return ALIASES[key] ?? null
}

let lastNominatimCall = 0

async function nominatimWait() {
  const elapsed = Date.now() - lastNominatimCall
  if (elapsed < 1100) await new Promise(r => setTimeout(r, 1100 - elapsed))
  lastNominatimCall = Date.now()
}

function extractNeighborhood(address: Record<string, string>): string | null {
  const raw = address.neighbourhood ?? address.suburb ?? address.city_district ?? null
  return normalizeNeighborhood(raw)
}

const reverseCache = new Map<string, string | null>()

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`
  if (reverseCache.has(key)) return reverseCache.get(key)!

  await nominatimWait()
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`,
      { headers: { 'User-Agent': 'Turnout/1.0 (event-planning-app)' }, cache: 'no-store' }
    )
    if (!res.ok) { reverseCache.set(key, null); return null }
    const data = await res.json()
    const neighborhood = extractNeighborhood(data.address ?? {})
    reverseCache.set(key, neighborhood)
    return neighborhood
  } catch {
    reverseCache.set(key, null)
    return null
  }
}

type ForwardResult = { lat: number; lng: number; neighborhood: string | null }

export async function forwardGeocode(address: string): Promise<ForwardResult | null> {
  await nominatimWait()
  try {
    const params = new URLSearchParams({
      q: `${address}, New York City`,
      format: 'json',
      addressdetails: '1',
      countrycodes: 'us',
      limit: '1',
    })
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params}`,
      { headers: { 'User-Agent': 'Turnout/1.0 (event-planning-app)' }, cache: 'no-store' }
    )
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.[0]) return null
    const result = data[0]
    return {
      lat: parseFloat(result.lat),
      lng: parseFloat(result.lon),
      neighborhood: extractNeighborhood(result.address ?? {}),
    }
  } catch {
    return null
  }
}
