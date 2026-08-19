// Freddy's Bar adapter. Squarespace event collection at freddysbar.com/events
// (?format=json → `upcoming`). ~150 upcoming listings — indie/Americana music,
// comedy and music open mics, burlesque, residencies. Freddy's per-item
// Squarespace location is misconfigured (every event carries the same wrong
// lower-Manhattan coordinate), so we pin to the real venue and let the LLM
// classify pass sort relevance/category. Most nights are free (walk_in); a
// cover shows up as `door`.

import type { Candidate, FetchOptions } from '../types.ts'
import { fetchSquarespaceEvents, type FixedVenue, type SquarespaceItem } from '../squarespace.ts'
import { classifyEvent, type EventCategory } from '../../_shared/event-categories.ts'

// 627 5th Ave, South Slope, Brooklyn. Neighborhood is left to the processor's
// reverse-geocode so it matches the rest of the events table.
const FREDDYS: FixedVenue = {
  name: "Freddy's Bar",
  street_address: '627 5th Ave, Brooklyn, NY 11215',
  borough: 'Brooklyn',
  latitude: 40.6658,
  longitude: -73.9881,
}

function admissionFor(item: SquarespaceItem) {
  const text = `${item.title} ${item.excerpt ?? ''}`
  return /\bcover\b|\$\d/i.test(text) ? 'door' as const : 'walk_in' as const
}

// Freddy's is a live-music bar with comedy mics, burlesque and film nights.
// Keyword-classify the title; fall back to 'music' (its default programming).
function category(item: SquarespaceItem): EventCategory {
  const c = classifyEvent({ title: item.title, venueName: "Freddy's Bar" })
  return c === 'community' ? 'music' : c
}

export function fetchFreddysEvents(opts: FetchOptions): Promise<Candidate[]> {
  return fetchSquarespaceEvents(
    {
      source: 'freddys',
      sourceDisplayName: "Freddy's Bar",
      collectionUrl: 'https://www.freddysbar.com/events',
      fixedVenue: FREDDYS,
      admissionFor,
      category,
    },
    opts,
  )
}
