// Fetches a user-pasted URL and extracts event fields via JSON-LD + OG meta.
// Runs server-side (Deno) so mobile doesn't need to deal with CORS or shipping
// a user-agent that event sites will accept. Mirrors web parseEventUrl.

import { parseEventHtml, type ParsedEventData } from '../_shared/parse-event-html.ts'
import { forwardGeocode } from '../_shared/neighborhoods.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const BLOCKED_HOSTS = /^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0)/
const PRIVATE_172 = /^172\.(1[6-9]|2\d|3[01])\./

function log(payload: Record<string, unknown>) {
  console.log('[event-import]', JSON.stringify(payload))
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let url: string
  try {
    const body = await req.json()
    url = String(body.url ?? '').trim()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  if (!url) return json({ error: 'url is required' }, 400)

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    log({ outcome: 'invalid-url' })
    return json({ error: "That doesn't look like a valid link." })
  }

  const host = parsed.hostname.replace(/^www\./, '')

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    log({ host, outcome: 'bad-protocol' })
    return json({ error: 'Link must start with http:// or https://' })
  }
  if (BLOCKED_HOSTS.test(parsed.hostname) || PRIVATE_172.test(parsed.hostname)) {
    log({ host, outcome: 'blocked' })
    return json({ error: "That link isn't allowed." })
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EventPlanner/1.0; +https://eventplanner.app)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      log({ host, outcome: 'fetch-not-ok', status: res.status })
      return json({ error: `The page wouldn't load (status ${res.status}). Please fill in the fields below.` })
    }
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('text/html')) {
      log({ host, outcome: 'not-html', contentType })
      return json({ error: "That link doesn't point to a webpage we can read." })
    }
    const html = await res.text()
    const data: ParsedEventData = parseEventHtml(html, url)
    const extracted = (['title', 'date', 'venue_name', 'description', 'street_address'] as const).filter((k) => data[k])
    if (extracted.length === 0) {
      log({ host, outcome: 'empty-shell', htmlLength: html.length })
      return json({ error: "We couldn't find event details on that page. Please fill in the fields below." })
    }
    if (data.street_address) {
      const geo = await forwardGeocode(data.street_address)
      if (geo?.neighborhood) data.neighborhood = geo.neighborhood
    }
    log({ host, outcome: 'ok', extracted })
    return json({ data })
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') {
      log({ host, outcome: 'timeout' })
      return json({ error: 'The page took too long to load. Please fill in the fields below.' })
    }
    log({ host, outcome: 'fetch-error', message: e instanceof Error ? e.message : 'unknown' })
    return json({ error: "We couldn't reach that page. Please fill in the fields below." })
  }
})
