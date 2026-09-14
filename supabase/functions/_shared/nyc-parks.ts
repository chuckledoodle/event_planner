// Offline resolver for NYC Parks property + recreation-center names.
//
// The NYC.gov events feed locates most events by park or room name
// ("Arsenal in Central Park", "Gymnasium in St. John's Recreation Center").
// Mapbox's address geocoder can't place those -- it answers with the borough
// itself and no neighborhood, so the sync dropped ~60% of the feed. This
// matches the name against a bundled centroid index instead (built by
// scripts/build-nyc-parks-index.ts from NYC Open Data). Deterministic, free.

import parks from './data/nyc-parks.json' with { type: 'json' }

type Entry = [name: string, borough: string, lat: number, lng: number]
export type ParkMatch = { name: string; borough: string; lat: number; lng: number }

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/&rsquo;|&#8217;|[’‘]/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\brec\b\.?/g, 'recreation')
    .replace(/[^a-z0-9'& ]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^the /, '')
    .trim()
}

let index: Map<string, Map<string, Entry>> | null = null
function byBorough(borough: string): Map<string, Entry> {
  if (!index) {
    index = new Map()
    for (const e of parks as Entry[]) {
      const m = index.get(e[1]) ?? new Map<string, Entry>()
      if (!m.has(norm(e[0]))) m.set(norm(e[0]), e)
      index.set(e[1], m)
    }
  }
  return index.get(borough) ?? new Map()
}

// Names to try, most specific first: the part after the last " in "
// (feature IN park), the text before a " - " or "," qualifier, the whole string.
function candidates(address: string): string[] {
  const clean = address.replace(/\s+/g, ' ').trim()
  const out: string[] = []
  const tail = /\bin (.+)$/i.exec(clean)?.[1]
  if (tail) out.push(tail)
  const head = clean.split(/\s[-–]\s|,/)[0]
  if (head && head !== clean) out.push(head)
  out.push(clean)
  // "Faber Park Recreation Center" / "McCarren Play Center": the building is
  // not always in the structures file, but its park is.
  for (const c of [...out]) {
    const m = /^(.+?)\s+(recreation|rec|play) center$/i.exec(c)
    if (m) out.push(/\bpark$/i.test(m[1]) ? m[1] : `${m[1]} Park`, m[1])
  }
  return out
}

export function resolveParkVenue(address: string | null | undefined, borough: string): ParkMatch | null {
  if (!address) return null
  const table = byBorough(borough)
  if (table.size === 0) return null
  const toMatch = (e: Entry): ParkMatch => ({ name: e[0], borough: e[1], lat: e[2], lng: e[3] })
  for (const c of candidates(address)) {
    const n = norm(c)
    if (n.length < 6) continue   // the dataset has entries literally named "Park"
    const exact = table.get(n)
    if (exact) return toMatch(exact)
  }
  // Containment fallback for qualified names ("Greenbelt Recreation Center in
  // Greenbelt Recreation Center", "Kissena Park Velodrome"). Only long names,
  // same borough, so "Park" alone can never match.
  for (const c of candidates(address)) {
    const n = norm(c)
    if (n.length < 10) continue
    for (const [key, e] of table) {
      if (key.length >= 10 && (n.endsWith(' ' + key) || n.startsWith(key + ' '))) return toMatch(e)
    }
  }
  return null
}
