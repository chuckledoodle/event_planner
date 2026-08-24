// HTTP entry point for the fetch stage of the curated-events pipeline.
// Scheduled by pg_cron; can also be invoked manually via `curl`.
//
// Query params:
//   ?source=nypl      Run only the named source. Default: all enabled sources.
//   ?test=true        Cap each adapter to a single page + small page size.
//
// This stage only fetches sources and writes candidates to
// event_ingest_queue. LLM processing runs asynchronously in
// process-curated-events, drained every few minutes by its own cron.

import { runFetch, type RunFetchResult } from './runner.ts'
import { enabledSources } from './sources.ts'
import type { EventSource } from '../_shared/types.ts'

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const test = url.searchParams.get('test') === 'true'
  const refresh = url.searchParams.get('refresh') === 'true'
  const sourceParam = url.searchParams.get('source')

  const all = enabledSources()
  let sources: EventSource[]
  if (sourceParam) {
    if (!all.includes(sourceParam as EventSource)) {
      return json({ error: `unknown source '${sourceParam}'`, enabled: all }, 400)
    }
    sources = [sourceParam as EventSource]
  } else {
    sources = all
  }

  try {
    const result: RunFetchResult = await runFetch({ sources, test, refresh })
    return json(result)
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500)
  }
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
