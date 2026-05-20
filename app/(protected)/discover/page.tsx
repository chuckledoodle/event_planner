import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NYC_BOROUGHS } from '@/lib/boroughs'
import BoroughFilter from './_components/borough-filter'
import SourceFilter from './_components/source-filter'
import EventCard from './_components/event-card'
import CreateEventForm from './_components/create-event-form'

const FOF_VALUE = 'friends_of_friends'

type FriendshipRow = {
  requester_id: string
  addressee_id: string
}

type AllowlistRow = {
  granting_user_id: string
  visible_user_id: string
}

function parseMulti(param: string | string[] | undefined): string[] {
  if (!param) return []
  return Array.isArray(param) ? param : [param]
}

async function getFofEventIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  boroughs: string[]
): Promise<string[]> {
  const { data: myFriendshipData } = await supabase
    .from('friendships')
    .select('requester_id, addressee_id')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .eq('status', 'accepted')

  const myFriendIds = ((myFriendshipData as unknown as FriendshipRow[]) ?? [])
    .map(f => f.requester_id === userId ? f.addressee_id : f.requester_id)

  if (myFriendIds.length === 0) return []

  const { data: allowlistData } = await admin
    .from('fof_allowlist')
    .select('granting_user_id, visible_user_id')
    .in('granting_user_id', myFriendIds)

  const allowlistRows = (allowlistData as unknown as AllowlistRow[]) ?? []

  const part1GrantingIds = [...new Set(
    allowlistRows.filter(r => r.visible_user_id === userId).map(r => r.granting_user_id)
  )]
  const part2VisibleIds = allowlistRows
    .filter(r => r.visible_user_id !== userId && !myFriendIds.includes(r.visible_user_id))
    .map(r => r.visible_user_id)

  const fofUserIds = new Set<string>(part2VisibleIds)

  if (part1GrantingIds.length > 0) {
    const { data: grantingFriendships } = await admin
      .from('friendships')
      .select('requester_id, addressee_id')
      .or(`requester_id.in.(${part1GrantingIds.join(',')}),addressee_id.in.(${part1GrantingIds.join(',')})`)
      .eq('status', 'accepted')

    for (const f of (grantingFriendships as unknown as FriendshipRow[]) ?? []) {
      const grantingId = part1GrantingIds.includes(f.requester_id) ? f.requester_id : f.addressee_id
      const fofId = grantingId === f.requester_id ? f.addressee_id : f.requester_id
      if (fofId !== userId && !myFriendIds.includes(fofId)) fofUserIds.add(fofId)
    }
  }

  if (fofUserIds.size === 0) return []

  const { data: interestData } = await supabase
    .from('event_interests')
    .select('event_id, event:events(id, date, borough)')
    .in('user_id', [...fofUserIds])

  type InterestRow = { event_id: string; event: { id: string; date: string; borough: string | null } | null }
  const now = new Date().toISOString()
  const rows = (interestData as unknown as InterestRow[]) ?? []

  return rows
    .filter(r => r.event !== null && r.event!.date >= now)
    .filter(r => boroughs.length === 0 || (r.event!.borough !== null && boroughs.includes(r.event!.borough)))
    .map(r => r.event_id)
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ borough?: string | string[]; source?: string | string[] }>
}) {
  const { borough: boroughParam, source: sourceParam } = await searchParams
  const boroughs = parseMulti(boroughParam)
  const sources = parseMulti(sourceParam)
  const isFof = sources.includes(FOF_VALUE)

  const supabase = await createClient()
  const admin = createAdminClient()
  const { data: { user } } = await supabase.auth.getUser()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let events: any[] = []

  if (isFof) {
    const fofEventIds = await getFofEventIds(supabase, admin, user!.id, boroughs)

    if (fofEventIds.length > 0) {
      const { data } = await supabase
        .from('events')
        .select('*, creator:users!created_by(id,name,profile_photo_url)')
        .in('id', fofEventIds)
        .gte('date', new Date().toISOString())
        .order('date', { ascending: true })
        .limit(50)
      events = data ?? []
    }
  } else {
    let query = supabase
      .from('events')
      .select('*, creator:users!created_by(id,name,profile_photo_url)')
      .gte('date', new Date().toISOString())
      .order('date', { ascending: true })
      .limit(50)

    if (boroughs.length > 0) query = query.in('borough', boroughs)
    if (sources.length > 0) query = query.in('source', sources)

    const { data } = await query
    events = data ?? []
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eventIds = events.map((e: any) => e.id)
  const { data: interests } = eventIds.length > 0
    ? await supabase
        .from('event_interests')
        .select('event_id, status')
        .eq('user_id', user!.id)
        .in('event_id', eventIds)
    : { data: [] }

  const interestMap: Record<string, 'going' | 'interested'> = {}
  interests?.forEach((i) => { interestMap[i.event_id] = i.status })

  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Discover</h1>
        <CreateEventForm boroughs={NYC_BOROUGHS} />
      </div>
      <div className="space-y-2">
        <BoroughFilter boroughs={NYC_BOROUGHS} selected={boroughs} />
        <SourceFilter selected={sources} />
      </div>
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {events?.length === 0 && (
          <p className="text-sm text-gray-500 col-span-full">
            {isFof ? 'No friends-of-friends activity yet.' : 'No upcoming events.'}
          </p>
        )}
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {events.map((event: any) => {
          const creator = event.creator && event.source === 'user_created' && event.created_by !== user!.id
            ? { id: event.creator.id, name: event.creator.name, photoUrl: event.creator.profile_photo_url }
            : null
          return (
            <EventCard
              key={event.id}
              event={event}
              userInterest={interestMap[event.id] ?? null}
              creator={creator}
            />
          )
        })}
      </div>
    </main>
  )
}
