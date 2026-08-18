// Shared type surface for the curated-events pipeline. Adapters return
// NormalizedEvent[]; the runner takes it from there.

import type { EventSource, EventAdmissionType } from '../_shared/types.ts'
import type { EventCategory } from '../_shared/event-categories.ts'

export type NormalizedEvent = {
  source: EventSource
  external_id: string
  title: string
  description: string | null
  date: string                      // UTC ISO
  venue_name: string
  street_address: string | null
  borough: string | null
  latitude: number | null
  longitude: number | null
  neighborhood: string | null
  admission_type: EventAdmissionType | null
  external_url: string
  // Metadata surfaced to the LLM classifier (structured sources only)
  event_type: string | null         // source's own event-type label
  audience: string | null           // source's own audience label(s), comma-joined
  source_display_name: string       // "NYPL", "Green-Wood" — for prompt context
  // Set by HTML-scrape adapters that call extractEvent() inline. When
  // present, the runner skips its own classify step and uses these values
  // directly. Absent for structured sources, which the runner classifies.
  pre_classified?: {
    category: EventCategory
    description: string | null      // polished description from the extract call
  }
}

export type SourceStats = {
  fetched: number                   // NormalizedEvent[] returned by adapter
  already_synced: number            // pre-LLM dropped as duplicate of an existing row
  llm_dropped: number               // LLM classified as not relevant
  llm_failed: number                // LLM call errored — event skipped defensively
  geocode_dropped: number           // no coords + geocoder failed → can't pin
  upserted: number                  // rows written to events
  errors: string[]                  // per-event errors; adapter-level errors bubble up
}

export type FetchOptions = {
  windowStart: Date
  windowEnd: Date
  seenExternalIds: Set<string>
  maxPages?: number                 // caps pagination; used by ?test=true
  pageSize?: number                 // overrides adapter's default page size; small in test mode
  errorSink?: string[]              // adapters push per-event errors (LLM, fetch) here
}

export type Adapter = (opts: FetchOptions) => Promise<NormalizedEvent[]>
