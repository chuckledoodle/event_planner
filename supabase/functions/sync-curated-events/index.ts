// HTTP entry point for the fetch stage of the curated-events pipeline.
// Scheduled by pg_cron; can also be invoked manually via `curl`.
//
// Query params:
//   ?source=nypl      Run only the named source.
//   (no source)       Fan out: one child invocation per enabled source, in
//                     parallel, each with its own function budget. The cron
//                     calls this form, so the source list lives only in
//                     sources.ts (the old cron carried its own copy and
//                     silently missed four sources added later).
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
  if (!sourceParam) return fanOut(req, all, { test, refresh })
  if (!all.includes(sourceParam as EventSource)) {
    return json({ error: `unknown source '${sourceParam}'`, enabled: all }, 400)
  }

  try {
    const result: RunFetchResult = await runFetch({ sources: [sourceParam as EventSource], test, refresh })
    return json(result)
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500)
  }
})

// One child request per source, all at once. A slow source (BPL's polite
// crawl delay once ran ~150s) no longer blocks the others, and the parent only
// waits for the slowest child. The caller's Authorization header is passed
// through so the children are invoked with the same credentials.
async function fanOut(req: Request, sources: EventSource[], opts: { test: boolean; refresh: boolean }): Promise<Response> {
  const base = Deno.env.get('SUPABASE_URL')
  if (!base) return json({ error: 'SUPABASE_URL not set' }, 500)
  const flags = `${opts.test ? '&test=true' : ''}${opts.refresh ? '&refresh=true' : ''}`
  const headers = { 'content-type': 'application/json', authorization: req.headers.get('authorization') ?? '' }
  const settled = await Promise.allSettled(sources.map(async (source) => {
    const res = await fetch(`${base}/functions/v1/sync-curated-events?source=${source}${flags}`, { method: 'POST', headers, body: '{}' })
    const body = await res.json().catch(() => null)
    return { source, status: res.status, ...(body && typeof body === 'object' ? body : {}) }
  }))
  const results = settled.map((r, i) => r.status === 'fulfilled' ? r.value : { source: sources[i], error: String(r.reason) })
  const failed = results.filter((r) => 'error' in r || (r as { status?: number }).status !== 200).length
  return json({ fanned_out: sources.length, failed, results })
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
