// Brooklyn Comedy Collective adapter. Squarespace event collection at
// brooklyncc.com/show-schedule (?format=json → `upcoming`). ~100 upcoming
// shows, almost all at Eris (167 Graham Ave) across its rooms — Mainstage,
// Deep Space, the Pig Pen — plus the occasional off-site show. Per-item
// location is reliable here, so we use it (no fixed venue). This is a curated
// comedy venue (every listing is a real show), so we fast-path it: category is
// assigned deterministically and the LLM is skipped. Free mics → pwyw.

import type { Candidate, FetchOptions } from '../types.ts'
import { fetchSquarespaceEvents, type SquarespaceItem } from '../squarespace.ts'
import { classifyEvent, type EventCategory } from '../../_shared/event-categories.ts'

function admissionFor(item: SquarespaceItem) {
  const text = `${item.title} ${item.excerpt ?? ''}`
  return /\b(open mic|free)\b/i.test(text) ? 'pwyw' as const : null
}

// Keyword-classify the title; fall back to 'comedy' (it's a comedy collective —
// quirky show titles that match no keyword are still comedy).
function category(item: SquarespaceItem): EventCategory {
  const c = classifyEvent({ title: item.title, venueName: 'Brooklyn Comedy Collective' })
  return c === 'community' ? 'comedy' : c
}

export function fetchBrooklynComedyCollectiveEvents(opts: FetchOptions): Promise<Candidate[]> {
  return fetchSquarespaceEvents(
    {
      source: 'brooklyn_comedy_collective',
      sourceDisplayName: 'Brooklyn Comedy Collective',
      collectionUrl: 'https://www.brooklyncc.com/show-schedule',
      admissionFor,
      category,
    },
    opts,
  )
}
