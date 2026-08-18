// Polite HTML fetcher for HTML-scrape adapters (BPL, QPL, BBG, Symphony Space).
//
// - Identifies itself via a realistic browser User-Agent — default Deno UA
//   gets 403'd by many library CMSes.
// - Waits at least MIN_DELAY_MS between hits to the same host (per-host mutex);
//   keeps us inside robots.txt Crawl-delay budgets without shipping a full
//   robots parser.
// - Aborts individual requests after PER_REQUEST_TIMEOUT_MS.
//
// Intentionally in-memory only — no filesystem cache. Edge Functions are
// short-lived and cache misses across invocations are cheap enough.

const USER_AGENT =
  'Mozilla/5.0 (compatible; EventPlannerBot/1.0; +https://eventplanner.app) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'

const PER_REQUEST_TIMEOUT_MS = 20_000
const DEFAULT_MIN_DELAY_MS = 2_000     // safe default when robots.txt is unspecified

// hostname → { lastRequestAt (ms), inFlight promise chain for serialization }
const hostState = new Map<string, { chain: Promise<unknown>; lastAt: number }>()

export type FetchHtmlOptions = {
  minDelayMs?: number     // per-host delay override (e.g. 30_000 for bklynlibrary.org)
  timeoutMs?: number
}

export async function fetchHtml(url: string, opts: FetchHtmlOptions = {}): Promise<string> {
  const host = new URL(url).hostname
  const minDelay = opts.minDelayMs ?? DEFAULT_MIN_DELAY_MS
  const timeout = opts.timeoutMs ?? PER_REQUEST_TIMEOUT_MS

  const state = hostState.get(host) ?? { chain: Promise.resolve(), lastAt: 0 }
  const next = state.chain.then(async () => {
    const elapsed = Date.now() - state.lastAt
    if (elapsed < minDelay) await sleep(minDelay - elapsed)
    const html = await fetchOnce(url, timeout)
    state.lastAt = Date.now()
    return html
  })
  state.chain = next.catch(() => undefined) // don't let one failure poison the chain
  hostState.set(host, state)
  return next as Promise<string>
}

async function fetchOnce(url: string, timeoutMs: number): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`fetchHtml ${res.status} ${res.statusText} — ${url}`)
  const ct = res.headers.get('content-type') ?? ''
  if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
    throw new Error(`fetchHtml non-HTML content-type "${ct}" — ${url}`)
  }
  return await res.text()
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Turn a page of raw HTML into a shorter LLM-friendly text blob. Strips
// scripts/styles/nav-heavy blocks, collapses whitespace, and truncates so
// we don't blow the model's input budget on WordPress boilerplate.
export function htmlToPlain(html: string, maxChars = 8_000): string {
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&(?:ldquo|rdquo);/g, '"')
    .replace(/&(?:lsquo|rsquo);/g, "'")
    .replace(/&(?:ndash|mdash);/g, '—')
    .replace(/&hellip;/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > maxChars ? text.slice(0, maxChars) : text
}
