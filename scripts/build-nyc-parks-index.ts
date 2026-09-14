// Builds supabase/functions/_shared/data/nyc-parks.json: one centroid per NYC
// Parks property and recreation center, keyed by the names the NYC.gov events
// feed uses ("Fort Tryon Park", "St. John's Recreation Center"). Mapbox's
// address geocoder can't place park names (it returns the borough), which
// silently dropped ~60% of the NYC.gov feed; sync-nyc-events resolves these
// offline via _shared/nyc-parks.ts instead.
//
// Sources (NYC Open Data, no key needed):
//   enfh-gkve  Parks Properties   (signname / name311 + multipolygon)
//   n8q6-i44s  Parks Structures   (recreation_center = true)
// Run:  npx tsx scripts/build-nyc-parks-index.ts
export {}

const PARKS = 'https://data.cityofnewyork.us/resource/enfh-gkve.json?$select=signname,name311,borough,multipolygon&retired=false&$limit=10000'
const RECS = 'https://data.cityofnewyork.us/resource/n8q6-i44s.json?recreation_center=true&$select=description,borough,multipolygon&$limit=1000'
const BOROUGH: Record<string, string> = { M: 'Manhattan', B: 'Brooklyn', Q: 'Queens', X: 'Bronx', R: 'Staten Island' }

type Ring = [number, number][]
// Area-weighted centroid of the largest polygon (shoelace). Good enough for a pin.
function centroid(multi: { coordinates: Ring[][] }): [number, number] | null {
  let best: { area: number; cx: number; cy: number } | null = null
  for (const poly of multi.coordinates) {
    const ring = poly[0]; if (!ring || ring.length < 3) continue
    let a = 0, cx = 0, cy = 0
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[i + 1]
      const f = x1 * y2 - x2 * y1; a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f
    }
    if (a === 0) continue
    const area = Math.abs(a / 2)
    if (!best || area > best.area) best = { area, cx: cx / (3 * a), cy: cy / (3 * a) }
  }
  return best ? [Number(best.cy.toFixed(5)), Number(best.cx.toFixed(5))] : null   // [lat, lng]
}
const parseGeom = (g: unknown) => typeof g === 'string' ? JSON.parse(g.replace(/'/g, '"')) : g

const out: [string, string, number, number][] = []
const seen = new Set<string>()
function add(name: string | undefined, boroughCode: string, geom: unknown) {
  const borough = BOROUGH[boroughCode]; if (!name || !borough || !geom) return
  const clean = name.replace(/\s*-\s*Building$/i, '').replace(/\s+/g, ' ').trim()
  const key = `${clean.toLowerCase()}|${borough}`; if (seen.has(key)) return
  const c = centroid(parseGeom(geom)); if (!c) return
  seen.add(key); out.push([clean, borough, c[0], c[1]])
}

async function main() {
  const parks = await (await fetch(PARKS)).json() as { signname?: string; name311?: string; borough: string; multipolygon?: unknown }[]
  for (const p of parks) { add(p.signname, p.borough, p.multipolygon); add(p.name311, p.borough, p.multipolygon) }
  const recs = await (await fetch(RECS)).json() as { description?: string; borough: string; multipolygon?: unknown }[]
  for (const r of recs) add(r.description, r.borough, r.multipolygon)

  out.sort((a, b) => a[0].localeCompare(b[0]))
  const fs = await import('node:fs')
  fs.writeFileSync('supabase/functions/_shared/data/nyc-parks.json', JSON.stringify(out))
  console.log(`parks rows ${parks.length}, rec centers ${recs.length} -> ${out.length} named entries written`)
}
main()
