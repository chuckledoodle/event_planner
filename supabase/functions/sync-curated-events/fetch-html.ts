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

// ---------- robots.txt ---------- //
//
// Honors the standing "robots.txt honored" crawl rule without shipping a full
// spec parser: per host we fetch /robots.txt once (cached), pick the record
// for our agent token (falling back to '*'), and apply longest-match
// Allow/Disallow plus Crawl-delay. Wildcards ('*', '$') are not modeled — a
// good-enough approximation that errs toward not crawling.

const ROBOT_AGENT_TOKEN = 'eventplannerbot'   // product token inside USER_AGENT

type RobotsRule = { allow: boolean; path: string }
type RobotsRules = { rules: RobotsRule[]; crawlDelayMs: number | null }

const ALLOW_ALL: RobotsRules = { rules: [], crawlDelayMs: null }

// origin (https://host) → resolved rules for our agent. Promise-cached so
// concurrent adapters share one fetch.
const robotsCache = new Map<string, Promise<RobotsRules>>()

function getRobots(origin: string): Promise<RobotsRules> {
  const cached = robotsCache.get(origin)
  if (cached) return cached
  const p = fetchRobots(origin).catch(() => ALLOW_ALL)  // unreachable robots.txt ⇒ allow
  robotsCache.set(origin, p)
  return p
}

async function fetchRobots(origin: string): Promise<RobotsRules> {
  const res = await fetch(`${origin}/robots.txt`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  })
  // 4xx/5xx or non-text ⇒ treat as "no restrictions".
  if (!res.ok) return ALLOW_ALL
  return parseRobots(await res.text())
}

function parseRobots(txt: string): RobotsRules {
  // Group directives by the user-agent(s) they apply to (RFC-style: a run of
  // consecutive User-agent lines shares the rules that follow).
  const byAgent = new Map<string, RobotsRules>()
  const ensure = (a: string): RobotsRules => {
    let g = byAgent.get(a)
    if (!g) { g = { rules: [], crawlDelayMs: null }; byAgent.set(a, g) }
    return g
  }
  let currentAgents: string[] = []
  let sawRuleSinceAgent = false

  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (!line) continue
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const field = line.slice(0, idx).trim().toLowerCase()
    const value = line.slice(idx + 1).trim()

    if (field === 'user-agent') {
      if (sawRuleSinceAgent) { currentAgents = []; sawRuleSinceAgent = false }
      currentAgents.push(value.toLowerCase())
    } else if (field === 'disallow' || field === 'allow') {
      sawRuleSinceAgent = true
      if (value) for (const a of currentAgents) ensure(a).rules.push({ allow: field === 'allow', path: value })
    } else if (field === 'crawl-delay') {
      sawRuleSinceAgent = true
      const n = Number(value)
      if (!Number.isNaN(n)) for (const a of currentAgents) ensure(a).crawlDelayMs = n * 1000
    }
  }

  // Most specific record for us: a group naming our token, else '*'.
  for (const [agent, group] of byAgent) {
    if (agent.includes(ROBOT_AGENT_TOKEN)) return group
  }
  return byAgent.get('*') ?? ALLOW_ALL
}

// Longest-match wins between Allow and Disallow; unmatched ⇒ allowed.
function pathAllowed(rules: RobotsRule[], path: string): boolean {
  let best: RobotsRule | null = null
  for (const r of rules) {
    if (path.startsWith(r.path) && (!best || r.path.length > best.path.length)) best = r
  }
  return !best || best.allow
}

export type FetchHtmlOptions = {
  minDelayMs?: number     // per-host delay override (e.g. 30_000 for bklynlibrary.org)
  timeoutMs?: number
}

// Core polite fetch: robots gate + per-host serialized delay + honest UA.
// Both fetchHtml and fetchText build on this so JSON/feed sources honor the
// same crawl rules as HTML scrapes.
async function politeFetch(
  url: string,
  opts: { accept: string; timeoutMs?: number; minDelayMs?: number },
): Promise<Response> {
  const parsed = new URL(url)
  const host = parsed.hostname
  const timeout = opts.timeoutMs ?? PER_REQUEST_TIMEOUT_MS

  const robots = await getRobots(parsed.origin)
  if (!pathAllowed(robots.rules, parsed.pathname)) {
    throw new Error(`robots.txt disallows ${parsed.pathname} on ${host}`)
  }
  // Delay policy: an explicit per-adapter minDelayMs is a deliberate override —
  // the adapter author has judged a polite rate for that host (e.g. BPL uses 3s
  // for a few dozen requests/day with an honest UA), so honor it as given.
  // Otherwise fall back to the site's robots Crawl-delay, capped so a
  // pathological value (BPL's robots asks 30s) can't blow the 150s wall-clock.
  const ROBOTS_DELAY_CAP_MS = 10_000
  const minDelay = opts.minDelayMs
    ?? Math.max(DEFAULT_MIN_DELAY_MS, Math.min(robots.crawlDelayMs ?? 0, ROBOTS_DELAY_CAP_MS))

  const state = hostState.get(host) ?? { chain: Promise.resolve(), lastAt: 0 }
  const next = state.chain.then(async () => {
    const elapsed = Date.now() - state.lastAt
    if (elapsed < minDelay) await sleep(minDelay - elapsed)
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: opts.accept,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(timeout),
    })
    state.lastAt = Date.now()
    return res
  })
  state.chain = next.catch(() => undefined) // don't let one failure poison the chain
  hostState.set(host, state)
  return next as Promise<Response>
}

export async function fetchHtml(url: string, opts: FetchHtmlOptions = {}): Promise<string> {
  const res = await politeFetch(url, {
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    timeoutMs: opts.timeoutMs,
    minDelayMs: opts.minDelayMs,
  })
  if (!res.ok) throw new Error(`fetchHtml ${res.status} ${res.statusText} — ${url}`)
  const ct = res.headers.get('content-type') ?? ''
  if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
    throw new Error(`fetchHtml non-HTML content-type "${ct}" — ${url}`)
  }
  return await res.text()
}

// Polite fetch for non-HTML sources (JSON APIs, Atom/RSS feeds). Same robots +
// per-host delay + honest UA as fetchHtml, without the text/html assertion.
export async function fetchText(
  url: string,
  opts: { accept?: string; timeoutMs?: number; minDelayMs?: number } = {},
): Promise<string> {
  const res = await politeFetch(url, {
    accept: opts.accept ?? '*/*',
    timeoutMs: opts.timeoutMs,
    minDelayMs: opts.minDelayMs,
  })
  if (!res.ok) throw new Error(`fetchText ${res.status} ${res.statusText} — ${url}`)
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
