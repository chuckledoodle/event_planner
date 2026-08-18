// Registry of curated sources → their adapter. Adding a new source is
// one entry here plus the adapter file. Sources not in this map are
// unknown to the runner.

import type { EventSource } from '../_shared/types.ts'
import type { Adapter } from './types.ts'
import { fetchNyplEvents } from './adapters/nypl.ts'
import { fetchGreenWoodEvents } from './adapters/green-wood.ts'

type SourceEntry = {
  adapter: Adapter
  displayName: string       // shown in prompts and stats
}

export const SOURCES: Partial<Record<EventSource, SourceEntry>> = {
  nypl: { adapter: fetchNyplEvents, displayName: 'NYPL' },
  green_wood: { adapter: fetchGreenWoodEvents, displayName: 'Green-Wood Cemetery' },
  // bpl, qpl, nyhs, bbg, symphony_space registered as their adapters land
}

export function enabledSources(): EventSource[] {
  return Object.keys(SOURCES) as EventSource[]
}
