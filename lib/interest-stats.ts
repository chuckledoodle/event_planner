import type { BarGroup } from '@/components/interest-bar-chart'

export type InterestEventRow = {
  event: {
    date: string
    neighborhood: string | null
    borough: string | null
    venue_name: string
  } | null
}

export function aggregatePastGoingInterests(
  rows: InterestEventRow[],
): { byNeighborhood: BarGroup[]; byVenue: BarGroup[] } {
  const nbhdMap = new Map<string, number>()
  const venueMap = new Map<string, number>()
  const nowIso = new Date().toISOString()

  for (const r of rows) {
    if (!r.event || r.event.date >= nowIso) continue
    const nbhd = r.event.neighborhood ?? r.event.borough ?? 'Unknown'
    nbhdMap.set(nbhd, (nbhdMap.get(nbhd) ?? 0) + 1)
    const venue = r.event.venue_name || 'Unknown venue'
    venueMap.set(venue, (venueMap.get(venue) ?? 0) + 1)
  }

  const byNeighborhood = [...nbhdMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  const byVenue = [...venueMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  return { byNeighborhood, byVenue }
}
