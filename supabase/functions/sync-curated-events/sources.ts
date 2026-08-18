// Registry of curated sources → their adapter. Adding a new source is
// one entry here plus the adapter file. Sources not in this map are
// unknown to the runner.

import type { EventSource } from '../_shared/types.ts'
import type { Adapter } from './types.ts'
import { fetchNyplEvents } from './adapters/nypl.ts'

type SourceEntry = {
  adapter: Adapter
  displayName: string       // shown in prompts and stats
}

export const SOURCES: Partial<Record<EventSource, SourceEntry>> = {
  nypl: { adapter: fetchNyplEvents, displayName: 'NYPL' },
  // bpl, qpl, nyhs, bbg, green_wood, symphony_space registered in follow-on PRs
}

export function enabledSources(): EventSource[] {
  return Object.keys(SOURCES) as EventSource[]
}
