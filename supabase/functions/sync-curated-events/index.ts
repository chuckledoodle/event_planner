// HTTP entry point for the fetch stage of the curated-events pipeline.
// Scheduled by pg_cron; can also be invoked manually via `curl`.
//
// Query params:
//   ?source=nypl      Run only the named source.
//   (no source)       Fan out: queue one pg_net request per enabled source
//                     (fan_out_curated_sync RPC) and return. The cron calls
//                     this form, so the source list lives only in sources.ts
//                     (the old cron carried its own copy and silently missed
//                     four sources added later).
//   ?page=N           Chunk index for a paging source (NYPL); the runner
//                     queues N+1 itself while the source has more.
//   ?test=true        Cap each adapter to a single page + small page size.
//
// This stage only fetches sources and writes candidates to
// event_ingest_queue. LLM processing runs asynchronously in
// process-curated-events, drained every few minutes by its own cron.

import { runFetch, type RunFetchResult } from './runner.ts'
import { enabledSources } from './sources.ts'
import { createAdminClient } from '../_shared/supabase.ts'
import type { EventSource } from '../_shared/types.ts'

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const test = url.searchParams.get('test') === 'true'
  const refresh = url.searchParams.get('refresh') === 'true'
  const sourceParam = url.searchParams.get('source')
  const pageParam = url.searchParams.get('page')
  const page = pageParam === null ? undefined : Number(pageParam)
  if (page !== undefined && (!Number.isInteger(page) || page < 0)) {
    return json({ error: `bad page '${pageParam}'` }, 400)
  }

  const all = enabledSources()
  if (!sourceParam) return fanOut(all, { test, refresh })
  if (!all.includes(sourceParam as EventSource)) {
    return json({ error: `unknown source '${sourceParam}'`, enabled: all }, 400)
  }

  try {
    const result: RunFetchResult = await runFetch({ sources: [sourceParam as EventSource], test, refresh, page })
    return json(result)
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500)
  }
})

// One pg_net request per source, queued by Postgres and delivered as
// independent invocations (the proven 20260819 path). Fetching ourselves
// from here instead shared this function's worker across all 16 children
// and hit WORKER_RESOURCE_LIMIT. Returns as soon as the requests are queued;
// results land in event_ingest_queue and the sync logs.
async function fanOut(sources: EventSource[], opts: { test: boolean; refresh: boolean }): Promise<Response> {
  if (opts.test || opts.refresh) {
    // Flags can't ride along on the queued requests; run the capped form
    // in-process instead (only ever used by hand).
    const result: RunFetchResult = await runFetch({ sources, test: opts.test, refresh: opts.refresh })
    return json(result)
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('fan_out_curated_sync', { sources })
  if (error) return json({ error: error.message, sources }, 500)
  return json({ fanned_out: data, sources })
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
