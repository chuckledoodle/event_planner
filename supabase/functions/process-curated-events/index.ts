// HTTP entry point for the processor stage of the curated-events pipeline.
// Runs every few minutes via pg_cron. Drains up to CLAIM_LIMIT rows from
// event_ingest_queue per invocation, calls the LLM (classify or extract),
// resolves coordinates, and upserts the result into public.events.
//
// Rate-limited attempts get deferred back into the queue with a backoff
// delay instead of dropped — that's the whole point of Path C.

import { runProcess, type RunProcessResult } from './runner.ts'

Deno.serve(async (_req) => {
  try {
    const result: RunProcessResult = await runProcess()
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
