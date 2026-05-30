import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

type EventRow = {
  event: {
    id: string
    title: string
    date: string
    venue_name: string
    neighborhood: string | null
    borough: string | null
  } | null
}

type FriendshipRow = {
  requester_id: string
  addressee_id: string
  requester: { id: string; name: string } | null
  addressee: { id: string; name: string } | null
}

type OverlapRow = {
  user_id: string
  user: { id: string; name: string } | null
}

type Group = {
  name: string
  count: number
}

function BarRow({ name, count, max }: { name: string; count: number; max: number }) {
  const pct = Math.round((count / max) * 100)
  return (
    <div className="flex items-center gap-3">
      <span className="w-44 shrink-0 text-sm text-[#F2F2F5] truncate">{name}</span>
      <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
        <div className="h-full rounded-full bg-brand/60" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-6 shrink-0 text-right text-xs text-[#52525C]">{count}</span>
    </div>
  )
}

function Section({ title, groups, max }: { title: string; groups: Group[]; max: number }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider">{title}</h2>
      {groups.length === 0 ? (
        <p className="text-sm text-[#52525C]">Nothing yet.</p>
      ) : (
        <div className="space-y-3">
          {groups.map(g => (
            <BarRow key={g.name} name={g.name} count={g.count} max={max} />
          ))}
        </div>
      )}
    </section>
  )
}

export default async function ChartPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: raw } = await supabase
    .from('event_interests')
    .select('event:events(id,title,date,venue_name,neighborhood,borough)')
    .eq('user_id', user.id)
    .eq('status', 'going')

  const now = new Date().toISOString()
  const rows = ((raw as unknown as EventRow[]) ?? [])
    .filter(r => r.event !== null && r.event.date < now)

  const nbhdMap = new Map<string, number>()
  const venueMap = new Map<string, number>()

  for (const r of rows) {
    const e = r.event!
    const nbhd = e.neighborhood ?? e.borough ?? 'Unknown'
    nbhdMap.set(nbhd, (nbhdMap.get(nbhd) ?? 0) + 1)
    const venue = e.venue_name || 'Unknown venue'
    venueMap.set(venue, (venueMap.get(venue) ?? 0) + 1)
  }

  const byNeighborhood = [...nbhdMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  const byVenue = [...venueMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  const maxNbhd  = byNeighborhood[0]?.count ?? 1
  const maxVenue = byVenue[0]?.count ?? 1

  // Top friends by event overlap
  const myPastEventIds = rows.map(r => r.event!.id)
  let topFriends: Group[] = []

  if (myPastEventIds.length > 0) {
    const { data: friendshipData } = await supabase
      .from('friendships')
      .select('requester_id, addressee_id, requester:users!requester_id(id,name), addressee:users!addressee_id(id,name)')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .eq('status', 'accepted')

    const friends = ((friendshipData as unknown as FriendshipRow[]) ?? []).map(f =>
      f.requester_id === user.id ? f.addressee! : f.requester!
    )

    if (friends.length > 0) {
      const friendIds = friends.map(f => f.id)
      const { data: overlapData } = await supabase
        .from('event_interests')
        .select('user_id, user:users(id,name)')
        .in('user_id', friendIds)
        .in('event_id', myPastEventIds)
        .eq('status', 'going')

      const countMap = new Map<string, { name: string; count: number }>()
      for (const r of (overlapData as unknown as OverlapRow[]) ?? []) {
        const name = r.user?.name ?? 'Unknown'
        const existing = countMap.get(r.user_id)
        countMap.set(r.user_id, { name, count: (existing?.count ?? 0) + 1 })
      }

      topFriends = [...countMap.values()]
        .sort((a, b) => b.count - a.count)
    }
  }

  const maxOverlap = topFriends[0]?.count ?? 1

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-10">
      <div>
        <h1 className="text-xl font-bold text-[#F2F2F5]">Chart</h1>
        <p className="text-xs text-[#3A3A45] mt-0.5 font-mono tracking-wider">40°42′N 74°00′W · NYC</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-[#52525C] text-center py-12">
          No past events yet. Events you mark Going will appear here.
        </p>
      ) : (
        <>
          <Section title="By Neighborhood" groups={byNeighborhood} max={maxNbhd} />
          <Section title="By Venue"         groups={byVenue}         max={maxVenue} />
          <Section title="Top Friends"      groups={topFriends}      max={maxOverlap} />
        </>
      )}
    </main>
  )
}
