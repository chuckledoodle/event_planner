// Convert a NY-local wall-clock datetime (no timezone) to a UTC Date.
// Handles DST correctly by asking Intl what NY renders for a UTC guess and
// correcting by the difference. Format: `yyyy-MM-ddTHH:mm[:ss]` — matches
// what the LLM extractor is prompted to return and what BPL's slug parser
// produces.

export function parseNyLocalIso(iso: string): Date | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?/)
  if (!m) return null
  const [, y, mo, d, h, min] = m
  const asUtcGuess = Date.UTC(+y, +mo - 1, +d, +h, +min)
  const nyRender = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(asUtcGuess))
  const get = (t: string) => Number(nyRender.find((p) => p.type === t)!.value)
  const echo = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'))
  const utc = new Date(asUtcGuess + (asUtcGuess - echo))
  return Number.isNaN(utc.getTime()) ? null : utc
}
