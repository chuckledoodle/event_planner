// Registry of curated sources → their adapter. Adding a new source is
// one entry here plus the adapter file. Sources not in this map are
// unknown to the runner.

import type { EventSource } from '../_shared/types.ts'
import type { Adapter } from './types.ts'
import { fetchNyplEvents } from './adapters/nypl.ts'
import { fetchGreenWoodEvents } from './adapters/green-wood.ts'
import { fetchNyHistoricalEvents } from './adapters/ny-historical.ts'
import { fetchBplEvents } from './adapters/bpl.ts'
import { fetchQplEvents } from './adapters/qpl.ts'
import { fetchBbgEvents } from './adapters/bbg.ts'
import { fetchSymphonySpaceEvents } from './adapters/symphony-space.ts'
import { fetchBrooklynComedyCollectiveEvents } from './adapters/brooklyn-comedy-collective.ts'
import { fetchFreddysEvents } from './adapters/freddys.ts'
import { fetchTinyCupboardEvents } from './adapters/tiny-cupboard.ts'
import { fetchViewcyEvents } from './adapters/viewcy.ts'
import { fetchScreenSlateEvents } from './adapters/screen-slate.ts'
import { fetchNycParksEvents } from './adapters/nyc-parks.ts'
import { fetchElsewhereEvents } from './adapters/elsewhere.ts'
import { fetchPublicRecordsEvents } from './adapters/public-records.ts'
import { fetchHouseOfYesEvents } from './adapters/house-of-yes.ts'

type SourceEntry = {
  adapter: Adapter
  displayName: string       // shown in prompts and stats
}

export const SOURCES: Partial<Record<EventSource, SourceEntry>> = {
  nypl: { adapter: fetchNyplEvents, displayName: 'NYPL' },
  green_wood: { adapter: fetchGreenWoodEvents, displayName: 'Green-Wood Cemetery' },
  nyhs: { adapter: fetchNyHistoricalEvents, displayName: 'New York Historical' },
  bpl: { adapter: fetchBplEvents, displayName: 'Brooklyn Public Library' },
  qpl: { adapter: fetchQplEvents, displayName: 'Queens Public Library' },
  bbg: { adapter: fetchBbgEvents, displayName: 'Brooklyn Botanic Garden' },
  symphony_space: { adapter: fetchSymphonySpaceEvents, displayName: 'Symphony Space' },
  brooklyn_comedy_collective: {
    adapter: fetchBrooklynComedyCollectiveEvents,
    displayName: 'Brooklyn Comedy Collective',
  },
  freddys: { adapter: fetchFreddysEvents, displayName: "Freddy's Bar" },
  tiny_cupboard: { adapter: fetchTinyCupboardEvents, displayName: 'The Tiny Cupboard' },
  viewcy: { adapter: fetchViewcyEvents, displayName: 'Viewcy' },
  screen_slate: { adapter: fetchScreenSlateEvents, displayName: 'Screen Slate' },
  nyc_parks: { adapter: fetchNycParksEvents, displayName: 'NYC Parks' },
  elsewhere: { adapter: fetchElsewhereEvents, displayName: 'Elsewhere' },
  public_records: { adapter: fetchPublicRecordsEvents, displayName: 'Public Records' },
  house_of_yes: { adapter: fetchHouseOfYesEvents, displayName: 'House of Yes' },
}

export function enabledSources(): EventSource[] {
  return Object.keys(SOURCES) as EventSource[]
}
