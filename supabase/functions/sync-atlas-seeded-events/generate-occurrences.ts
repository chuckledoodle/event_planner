// Pure functions for expanding Atlas seed cadence rules into a list of
// event occurrences within a given window. Handles weekly / biweekly /
// monthly (with nth-weekday tokens) / daily, plus post-generation filters
// for season, hiatus, active_months, skip_months.
//
// All calendar math happens in the America/New_York timezone; only the
// final startsAt string is a UTC ISO. nyDate is the NY calendar date and
// is what the caller keys external_id on so the natural key matches the
// user's mental model even for late-night occurrences.

export type AtlasCadence = {
  freq: 'weekly' | 'biweekly' | 'monthly' | 'daily' | 'production_run' | 'listing_driven'
  byday?: string[]
  time_start?: string | null
  time_end?: string | null
  active_months?: number[]
  skip_months?: number[]
  time_note?: string
  note?: string
}

export type AtlasSeason = {
  start?: string
  end?: string
  hiatus?: { start: string; end: string; note?: string }
  start_note?: string
  note?: string
} | null | undefined

export type AtlasVenue = {
  name: string
  address: string
  borough: string
}

export type AtlasSeries = {
  id: string
  name: string
  category: string
  status: string
  venue: AtlasVenue
  cadence: AtlasCadence
  season?: AtlasSeason
  admission: 'open' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door'
  cost?: string
  url?: string
  blurb_facts?: string
  verify_by?: string
  verified?: unknown
  release_rule?: unknown
  notes?: string
}

export type Occurrence = {
  nyDate: string      // YYYY-MM-DD in America/New_York calendar
  startsAt: string    // UTC ISO string
}

// ISO weekday token → JS Date.getUTCDay() index (0 = Sunday)
const WEEKDAY_INDEX: Record<string, number> = {
  SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6,
}

// ---------- date helpers ---------- //

// Iterate calendar dates (YYYY-MM-DD strings) from `start` through `end`
// inclusive, treating each date as a NY calendar day. Because we only care
// about the date (not time), UTC iteration is safe and free of DST edges.
function* iterDates(start: Date, end: Date): Generator<Date> {
  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()))
  const stop = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()))
  while (cur.getTime() <= stop.getTime()) {
    yield new Date(cur.getTime())
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
}

function isoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

// Days-diff between two ISO dates, treating both as UTC midnight.
function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime()
  const to = new Date(`${toIso}T00:00:00Z`).getTime()
  return Math.round((to - from) / (24 * 60 * 60 * 1000))
}

// Given a NY calendar date (YYYY-MM-DD) and local wall-clock time (HH:MM),
// return the corresponding UTC ISO string. Uses Intl to determine the NY
// UTC-offset for that instant and corrects a UTC guess against it.
function nyLocalToUTC(dateIso: string, timeHhmm: string): string {
  const [yy, mm, dd] = dateIso.split('-').map(Number)
  const [hh, min] = timeHhmm.split(':').map(Number)
  // Treat the desired wall time as if it were UTC, then figure out how
  // NY renders that instant and correct by the difference.
  const asUtcGuess = Date.UTC(yy, mm - 1, dd, hh, min)
  const nyRender = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(asUtcGuess))
  const get = (t: string) => Number(nyRender.find(p => p.type === t)!.value)
  const nyEchoUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'))
  const offsetMs = asUtcGuess - nyEchoUtc
  return new Date(asUtcGuess + offsetMs).toISOString()
}

// ---------- cadence matchers ---------- //

function matchesWeekly(date: Date, byday: string[]): boolean {
  return byday.some(d => WEEKDAY_INDEX[d] === date.getUTCDay())
}

// Biweekly: anchor is season.start if present, else the first day in the
// window matching one of the byday values. From the anchor, only every
// other week counts.
function matchesBiweekly(date: Date, byday: string[], anchorIso: string): boolean {
  if (!matchesWeekly(date, byday)) return false
  const days = daysBetween(anchorIso, isoDate(date))
  return days >= 0 && days % 14 === 0
}

// Monthly nth-weekday tokens: "1SA" = first Saturday, "-1FR" = last Friday.
function matchesMonthlyByday(date: Date, byday: string[]): boolean {
  const y = date.getUTCFullYear()
  const m = date.getUTCMonth()
  return byday.some(token => {
    const parsed = token.match(/^(-?\d+)(SU|MO|TU|WE|TH|FR|SA)$/)
    if (!parsed) return false
    const nth = Number(parsed[1])
    const dow = WEEKDAY_INDEX[parsed[2]]
    if (date.getUTCDay() !== dow) return false
    if (nth > 0) {
      // Nth occurrence in the month: dayOfMonth is between (nth-1)*7+1 and nth*7.
      const dom = date.getUTCDate()
      return dom >= (nth - 1) * 7 + 1 && dom <= nth * 7
    } else {
      // Nth-from-end: e.g. -1 = last. Days remaining in month is 0..6.
      const lastDom = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
      const remaining = lastDom - date.getUTCDate()
      const rank = Math.abs(nth) - 1
      return remaining >= rank * 7 && remaining < (rank + 1) * 7
    }
  })
}

// ---------- filters ---------- //

function withinSeason(dateIso: string, season: AtlasSeason): boolean {
  if (!season) return true
  if (season.start && dateIso < season.start) return false
  if (season.end && dateIso > season.end) return false
  if (season.hiatus && dateIso >= season.hiatus.start && dateIso <= season.hiatus.end) return false
  return true
}

function withinMonthFilters(date: Date, cadence: AtlasCadence): boolean {
  const monthOneIndexed = date.getUTCMonth() + 1
  if (cadence.active_months?.length && !cadence.active_months.includes(monthOneIndexed)) return false
  if (cadence.skip_months?.length && cadence.skip_months.includes(monthOneIndexed)) return false
  return true
}

// ---------- entry point ---------- //

export function generateOccurrences(
  series: AtlasSeries,
  windowStart: Date,
  windowEnd: Date,
): Occurrence[] {
  const { cadence, season } = series
  if (cadence.freq === 'production_run' || cadence.freq === 'listing_driven') return []
  if (!cadence.time_start) return []

  // Iteration window: intersect the request window with the season bounds if
  // present. Avoids scanning months of dates we'll just filter out.
  const seasonStart = season?.start ? new Date(`${season.start}T00:00:00Z`) : null
  const seasonEnd = season?.end ? new Date(`${season.end}T00:00:00Z`) : null
  const iterStart = seasonStart && seasonStart > windowStart ? seasonStart : windowStart
  const iterEnd = seasonEnd && seasonEnd < windowEnd ? seasonEnd : windowEnd

  // Biweekly anchor.
  const biweeklyAnchor =
    cadence.freq === 'biweekly'
      ? (season?.start ?? isoDate(iterStart))
      : ''

  const out: Occurrence[] = []
  for (const d of iterDates(iterStart, iterEnd)) {
    const dateIso = isoDate(d)
    if (!withinSeason(dateIso, season)) continue
    if (!withinMonthFilters(d, cadence)) continue

    let matches = false
    switch (cadence.freq) {
      case 'daily':
        matches = true
        break
      case 'weekly':
        matches = !!cadence.byday && matchesWeekly(d, cadence.byday)
        break
      case 'biweekly':
        matches = !!cadence.byday && matchesBiweekly(d, cadence.byday, biweeklyAnchor)
        break
      case 'monthly':
        matches = !!cadence.byday && matchesMonthlyByday(d, cadence.byday)
        break
    }
    if (!matches) continue

    out.push({
      nyDate: dateIso,
      startsAt: nyLocalToUTC(dateIso, cadence.time_start),
    })
  }

  return out
}
