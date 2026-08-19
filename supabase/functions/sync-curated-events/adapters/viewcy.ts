// Viewcy adapter — one source, many venues. Iterates the verified NYC org
// handles and normalizes each venue's catalog. Per-host politeness (robots +
// delay) is handled inside fetchText, and fetches are serialized per host.

import type { Candidate, FetchOptions } from '../types.ts'
import { fetchViewcyOrg } from '../viewcy.ts'

// NYC venues confirmed to carry upcoming public inventory on Viewcy
// (validated 2026-08-18). Barbès/Jalopy also appear as seed series — those
// specific series are disabled in seed.json so Viewcy is the single source.
const HANDLES = [
  'barbes',           // Park Slope — world / jazz / folk / brass
  'theredpavilion',   // Bushwick — cabaret / variety / jazz
  'closeup',          // Lower East Side — creative / jazz
  'jalopytheatre',    // Red Hook — folk / roots (lessons filtered out)
  'thegreenroomplg',  // Prospect-Lefferts Gardens — intimate music
]

export async function fetchViewcyEvents(opts: FetchOptions): Promise<Candidate[]> {
  const testCap = opts.maxPages === 1 ? (opts.pageSize ?? 5) : Infinity
  const out: Candidate[] = []
  for (const handle of HANDLES) {
    try {
      for (const cand of await fetchViewcyOrg(handle, opts)) {
        out.push(cand)
        if (out.length >= testCap) return out
      }
    } catch (err) {
      opts.errorSink?.push(`viewcy ${handle}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return out
}
