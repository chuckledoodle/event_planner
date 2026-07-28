import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import InterestBarChart, { type BarGroup } from '@/components/interest-bar-chart'
import { aggregatePastGoingInterests, type InterestEventRow } from '@/lib/interest-stats'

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

export default async function ChartPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: raw } = await supabase
    .from('event_interests')
    .select('event:events(id,title,date,venue_name,neighborhood,borough)')
    .eq('user_id', user.id)
    .eq('status', 'going')

  const rows = (raw as unknown as (InterestEventRow & { event: (InterestEventRow['event'] & { id: string }) | null })[]) ?? []
  const { byNeighborhood, byVenue } = aggregatePastGoingInterests(rows)

  // Top friends by event overlap
  const myPastEventIds = rows
    .filter(r => r.event && r.event.date < new Date().toISOString())
    .map(r => r.event!.id)
  let topFriends: BarGroup[] = []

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

      topFriends = [...countMap.values()].sort((a, b) => b.count - a.count)
    }
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-10">
      <div>
        <h1 className="text-xl font-bold text-[#F2F2F5]">Chart</h1>
        <p className="text-xs text-[#3A3A45] mt-0.5 font-mono tracking-wider">40°42′N 74°00′W · NYC</p>
      </div>

      {myPastEventIds.length === 0 ? (
        <p className="text-sm text-[#52525C] text-center py-12">
          No past events yet. Events you mark Going will appear here.
        </p>
      ) : (
        <>
          <InterestBarChart title="By Neighborhood" groups={byNeighborhood} />
          <InterestBarChart title="By Venue"        groups={byVenue} />
          <InterestBarChart title="Top Friends"     groups={topFriends} />
        </>
      )}
    </main>
  )
}
