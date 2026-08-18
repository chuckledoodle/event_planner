// HTTP entry point for the shared curated-events ingester.
// Scheduled by pg_cron; can also be invoked manually via `curl` against
// the deployed function URL.
//
// Query params:
//   ?source=nypl      Run only the named source. Default: all enabled sources.
//   ?test=true        Cap each adapter to a single page for quick verification.

import { runSources, type RunResult } from './runner.ts'
import { enabledSources } from './sources.ts'
import type { EventSource } from '../_shared/types.ts'

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const test = url.searchParams.get('test') === 'true'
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
    const result: RunResult = await runSources({ sources, test })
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
