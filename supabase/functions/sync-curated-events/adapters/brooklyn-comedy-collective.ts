// Brooklyn Comedy Collective adapter. Squarespace event collection at
// brooklyncc.com/show-schedule (?format=json → `upcoming`). ~100 upcoming
// shows, almost all at Eris (167 Graham Ave) across its rooms — Mainstage,
// Deep Space, the Pig Pen — plus the occasional off-site show. Per-item
// location is reliable here, so we use it (no fixed venue); the LLM classify
// pass judges relevance and category. Free mics → pwyw.

import type { Candidate, FetchOptions } from '../types.ts'
import { fetchSquarespaceEvents, type SquarespaceItem } from '../squarespace.ts'

function admissionFor(item: SquarespaceItem) {
  const text = `${item.title} ${item.excerpt ?? ''}`
  return /\b(open mic|free)\b/i.test(text) ? 'pwyw' as const : null
}

export function fetchBrooklynComedyCollectiveEvents(opts: FetchOptions): Promise<Candidate[]> {
  return fetchSquarespaceEvents(
    {
      source: 'brooklyn_comedy_collective',
      sourceDisplayName: 'Brooklyn Comedy Collective',
      collectionUrl: 'https://www.brooklyncc.com/show-schedule',
      admissionFor,
    },
    opts,
  )
}
