// Shared type surface for the curated-events pipeline. Adapters return
// Candidate[] into the ingest queue; the processor drains the queue and
// upserts to public.events.

import type { EventSource, EventAdmissionType } from '../_shared/types.ts'
import type { EventCategory } from '../_shared/event-categories.ts'

// ---------- normalized shape ---------- //

// The shape adapters produce for structured sources — everything the app
// needs about the event other than what the LLM will decide (relevance,
// category, polished description).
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
  event_type: string | null         // source's own event-type label
  audience: string | null           // source's own audience label(s), comma-joined
  source_display_name: string       // "NYPL", "Green-Wood" — for prompt context
}

// ---------- queue candidate shape ---------- //

// Structured-source candidate: adapter has already fully normalized the
// event; processor only needs to call classify() to get relevance +
// category + polished description.
export type ClassifyCandidate = {
  kind: 'classify'
  source: EventSource
  external_id: string
  event: NormalizedEvent
  // Fast-path for trusted, pre-categorized sources (e.g. Viewcy): when set,
  // the processor skips the rate-limited LLM relevance/category call and uses
  // this category directly. Relevance is assumed — the adapter is responsible
  // for dropping non-events before emitting the candidate.
  preClassified?: { category: EventCategory }
}

// HTML-scrape candidate: adapter fetched the detail page's plain text but
// hasn't called the LLM yet. Processor calls extract() to get all the
// event fields at once. `partial` carries what the adapter can supply
// directly from the source (e.g. BPL's slug-embedded date).
export type ExtractCandidate = {
  kind: 'extract'
  source: EventSource
  external_id: string
  page_url: string
  page_text: string                     // htmlToPlain of the detail page
  date_hint: string | null              // NY-local yyyy-MM-ddTHH:mm if the source encodes it
  venue_hint: string | null             // known-good venue if the adapter has one
  source_display_name: string
  // Fields the adapter can pre-fill without the LLM. Used to seed the
  // final EventInsert after extract() returns; extract's own values take
  // precedence when both are present.
  partial: {
    date: string | null                 // UTC ISO if adapter knows it (BPL slug); else null
    venue_name: string | null
    borough: string | null
    latitude: number | null
    longitude: number | null
    neighborhood: string | null
  }
}

export type Candidate = ClassifyCandidate | ExtractCandidate

// ---------- fetch-stage stats ---------- //

export type FetchStats = {
  candidates_fetched: number        // total returned by adapter
  candidates_enqueued: number       // net-new writes to the queue
  candidates_deduped: number        // already present in queue or events
  errors: string[]                  // per-source fetch failures
  next_page?: number                // set when this run queued another chunk
}

// ---------- process-stage stats ---------- //

export type ProcessStats = {
  claimed: number                   // rows dequeued this run
  upserted: number                  // rows promoted to events
  llm_dropped: number               // LLM said not relevant
  rate_limited: number              // deferred to next run
  geocode_dropped: number           // no neighborhood after Mapbox
  failed_permanent: number          // exceeded max retries
  deduped: number                   // dropped as a cross-source duplicate
  errors: string[]                  // per-row unrecoverable errors
}

// ---------- fetch options passed to adapters ---------- //

export type FetchOptions = {
  windowStart: Date
  windowEnd: Date
  seenExternalIds: Set<string>      // union of events + queue rows
  maxPages?: number                 // caps pagination; used by ?test=true
  pageSize?: number                 // overrides adapter's default page size
  errorSink?: string[]              // adapters push per-event fetch errors here
  // Chunked fetch for heavy sources (NYPL). `page` is the chunk index the
  // runner is on; an adapter that pages sets `hasMore` when the source had
  // more past its chunk, and the runner queues the next chunk as its own
  // invocation (one request can't finish NYPL inside the 150s idle limit).
  pagination?: { page: number; hasMore: boolean }
}

export type Adapter = (opts: FetchOptions) => Promise<Candidate[]>

// ---------- category enum for schema validation ---------- //

export type { EventCategory }
export type { EventAdmissionType }
