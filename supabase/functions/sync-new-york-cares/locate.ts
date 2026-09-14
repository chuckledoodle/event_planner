// Turn a New York Cares location name + borough into a pin.
//
// The feed carries no address (it's revealed after signup), only a partner
// or venue name. Two layers, curated first:
//   1. partners.json — hand-verified street addresses, geocoded like any
//      seeded address. Source of truth; grows from the run's failure list.
//   2. Strict venue match — Search Box POI candidates, accepted only when
//      the hit sits in the feed's borough AND its name covers enough of
//      the feed's name. Rejects "River Fund" in Ohio and the wrong NYPL
//      branch; accepts "Hunter's Point South Park" for the conservancy.
// Anything else is dropped (counted as geocode_failed): a wrong pin is
// worse than no row.

import { forwardGeocode, forwardVenueCandidates, type ForwardResult } from '../_shared/neighborhoods.ts'
import partnersJson from './partners.json' with { type: 'json' }

type PartnerEntry = { address: string; borough?: string }
const PARTNERS = (partnersJson as { partners: Record<string, PartnerEntry> }).partners
const PARTNERS_BY_KEY = new Map(Object.entries(PARTNERS).map(([k, v]) => [normalizeKey(k), v]))

function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

// Share of the feed name's distinctive tokens that must appear in the
// Mapbox POI name. "NYPL - Hudson Park Branch" vs "New York Public Library"
// is 2/5 and rejected; "Hunters Point Parks Conservancy" vs "Hunter's Point
// South Park" is 3/4 and accepted.
const MIN_TOKEN_COVERAGE = 0.6

// Words that carry no identity: articles, the city itself, org suffixes.
const STOP = new Set([
  'the', 'a', 'an', 'of', 'and', 'at', 'in', 'for', 'on', 'to',
  'new', 'york', 'nyc', 'ny', 'city', 'inc', 'llc', 'org', 'corp', 'co',
])

export function nameTokens(name: string): Set<string> {
  const out = new Set<string>()
  for (const raw of name.toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9]+/)) {
    if (!raw || STOP.has(raw)) continue
    // Light plural stem so "parks" meets "park".
    out.add(raw.length > 3 && raw.endsWith('s') ? raw.slice(0, -1) : raw)
  }
  return out
}

export function nameMatches(feedName: string, poiName: string): boolean {
  const want = nameTokens(feedName)
  if (want.size === 0) return false
  const have = nameTokens(poiName)
  let hit = 0
  for (const t of want) if (have.has(t)) hit++
  return hit > 0 && hit / want.size >= MIN_TOKEN_COVERAGE
}

export type LocateResult = ForwardResult & {
  streetAddress: string | null
  via: 'partner' | 'venue_match'
}

export async function locate(locationName: string, borough: string): Promise<LocateResult | null> {
  const partner = PARTNERS_BY_KEY.get(normalizeKey(locationName))
  if (partner) {
    const geo = await forwardGeocode(partner.address, partner.borough ?? borough)
    if (!geo?.neighborhood) return null
    return { ...geo, borough: partner.borough ?? borough, streetAddress: partner.address, via: 'partner' }
  }

  const candidates = await forwardVenueCandidates(locationName)
  const pick = candidates.find(
    (c) => c.borough === borough && !!c.neighborhood && nameMatches(locationName, c.name),
  )
  if (!pick) return null
  return { lat: pick.lat, lng: pick.lng, neighborhood: pick.neighborhood, borough, streetAddress: null, via: 'venue_match' }
}
