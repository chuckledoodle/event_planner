// New York Cares session feed: fetch + shape check + row filter.
// Endpoint notes: docs/new-york-cares-api.md. No DB, no Mapbox here so the
// module can be exercised locally against the live feed.

const BASE = 'https://www.newyorkcares.org'
// Identify ourselves; the endpoint is the site's own search XHR, not a
// published API, so be a polite, recognisable client.
const USER_AGENT = 'AtlasNYC-sync/1.0 (+https://event-planner-plum-chi.vercel.app)'
const PAGE_DELAY_MS = 250
export const MAX_PAGES = 40

export type NycSession = {
  Id: string
  Project__c: string
  Name: string
  Public_Session_Name__c: string | null
  Session_Type__c: string | null
  Status__c: string | null
  Start_DateTime__c: string
  Borough__c: string | null
  Description__c: string | null
  Logistics_Timeline__c: string | null
  Location_Name__tl: string | null
  CommunityPartnerName__tl: string | null
  Capacity_Remaining__c: number | null
  Background_Check_Required__nyc: boolean | null
  CommitmentRequired__tl: boolean | null
}

type FeedPage = [{ success: boolean; message?: string; data: NycSession[] }]

// Feed spells the Bronx with the article; the app's borough column doesn't.
const BOROUGH_MAP: Record<string, string> = {
  Manhattan: 'Manhattan',
  Brooklyn: 'Brooklyn',
  Queens: 'Queens',
  'The Bronx': 'Bronx',
  Bronx: 'Bronx',
  'Staten Island': 'Staten Island',
}

export function normalizeBorough(raw: string | null | undefined): string | null {
  return raw ? (BOROUGH_MAP[raw] ?? null) : null
}

// Abort the run on the first row rather than upsert garbage if the site
// changes its response shape. Only the fields the mapping depends on.
const REQUIRED_KEYS: (keyof NycSession)[] = ['Id', 'Start_DateTime__c', 'Borough__c', 'Session_Type__c']

function assertShape(row: unknown): asserts row is NycSession {
  const r = row as Record<string, unknown> | null
  const missing = REQUIRED_KEYS.filter((k) => !r || !(k in r))
  if (missing.length) throw new Error(`New York Cares feed shape changed: missing ${missing.join(', ')}`)
}

export type FetchResult = {
  sessions: NycSession[]
  /** An empty page was reached before MAX_PAGES. */
  complete: boolean
  pages: number
}

export async function fetchSessions(maxPages = MAX_PAGES): Promise<FetchResult> {
  const seen = new Set<string>()
  const sessions: NycSession[] = []
  let page = 1
  let complete = false

  while (page <= maxPages) {
    const res = await fetch(`${BASE}/api/search/${page}?variant=full`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`New York Cares ${res.status} on page ${page}`)

    const body = (await res.json()) as FeedPage
    const rows = body?.[0]?.data
    if (!Array.isArray(rows)) throw new Error('New York Cares feed shape changed: no data array')
    if (rows.length === 0) {
      complete = true
      break
    }
    if (page === 1) assertShape(rows[0])

    for (const row of rows) {
      if (seen.has(row.Id)) continue
      seen.add(row.Id)
      sessions.push(row)
    }
    page++
    await new Promise((r) => setTimeout(r, PAGE_DELAY_MS))
  }

  return { sessions, complete, pages: page - 1 }
}

export type SkipReason =
  | 'unpublished' | 'not_individual' | 'virtual_or_unknown_borough'
  | 'commitment' | 'background_check' | 'full' | 'bad_date' | 'past'

// Why a session is not an Atlas event. Null = keep.
// Deliberately NOT applying the kid/family title filter: "Read with Kids at
// PS 123" is an adult volunteer shift, not children's programming.
export function skipReason(s: NycSession, now: Date): SkipReason | null {
  if (s.Status__c !== 'Published') return 'unpublished'
  if (s.Session_Type__c !== 'Individual Volunteering') return 'not_individual'
  if (!normalizeBorough(s.Borough__c)) return 'virtual_or_unknown_borough'
  if (s.CommitmentRequired__tl) return 'commitment'
  if (s.Background_Check_Required__nyc) return 'background_check'
  if ((s.Capacity_Remaining__c ?? 0) <= 0) return 'full'
  const t = Date.parse(s.Start_DateTime__c)
  if (Number.isNaN(t)) return 'bad_date'
  if (t < now.getTime()) return 'past'
  return null
}

export function sessionTitle(s: NycSession): string {
  return (s.Public_Session_Name__c ?? '').trim() || s.Name
}

export function sessionDescription(s: NycSession): string | null {
  const parts = [s.Description__c, s.Logistics_Timeline__c]
    .map((p) => (p ?? '').replace(/\r\n/g, '\n').trim())
    .filter(Boolean)
  return parts.length ? parts.join('\n\n') : null
}

export function sessionUrl(s: NycSession): string {
  return `${BASE}/project/${s.Id}`
}
