import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'
import { POPULAR_VENUES } from '@/lib/venues'
import NeighborhoodFilter from './_components/neighborhood-filter'
import VenueFilter from './_components/venue-filter'
import SourceFilter from './_components/source-filter'
import { MY_EVENTS_VALUE, FRIENDS_VALUE } from '@/lib/sources'
import EventCard, { type FriendAttendee } from './_components/event-card'
import CreateEventForm from './_components/create-event-form'

type FriendshipRow = {
  requester_id: string
  addressee_id: string
}

type AllowlistRow = {
  granting_user_id: string
  visible_user_id: string
}

type FriendInterestRow = {
  event_id: string
  status: 'going' | 'interested'
  user: { id: string; name: string; profile_photo_url: string | null } | null
}

function parseMulti(param: string | string[] | undefined): string[] {
  if (!param) return []
  return Array.isArray(param) ? param : [param]
}

async function getFriendAndFofUserIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<string[]> {
  const { data: friendshipData } = await supabase
    .from('friendships')
    .select('requester_id, addressee_id')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .eq('status', 'accepted')

  const friendIds = ((friendshipData as unknown as FriendshipRow[]) ?? [])
    .map(f => f.requester_id === userId ? f.addressee_id : f.requester_id)

  if (friendIds.length === 0) return []

  const { data: allowlistData } = await admin
    .from('fof_allowlist')
    .select('granting_user_id, visible_user_id')
    .in('granting_user_id', friendIds)

  const allowlistRows = (allowlistData as unknown as AllowlistRow[]) ?? []

  const part1GrantingIds = [...new Set(
    allowlistRows.filter(r => r.visible_user_id === userId).map(r => r.granting_user_id)
  )]
  const part2VisibleIds = allowlistRows
    .filter(r => r.visible_user_id !== userId && !friendIds.includes(r.visible_user_id))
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
      if (fofId !== userId && !friendIds.includes(fofId)) fofUserIds.add(fofId)
    }
  }

  return [...friendIds, ...fofUserIds]
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ neighborhood?: string | string[]; venue?: string | string[]; source?: string | string[] }>
}) {
  const { neighborhood: neighborhoodParam, venue: venueParam, source: sourceParam } = await searchParams
  const neighborhoods = parseMulti(neighborhoodParam)
  const venues = parseMulti(venueParam)
  const sources = parseMulti(sourceParam)
  const isMyEvents = sources.includes(MY_EVENTS_VALUE)
  const isFriendsCreated = sources.includes(FRIENDS_VALUE)

  const supabase = await createClient()
  const admin = createAdminClient()
  const { data: { user } } = await supabase.auth.getUser()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let events: any[] = []

  if (isMyEvents) {
    let query = supabase
      .from('events')
      .select('*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)')
      .eq('created_by', user!.id)
      .gte('date', new Date().toISOString())
      .order('date', { ascending: true })
      .limit(50)

    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods)
    if (venues.length > 0) query = query.in('venue_name', venues)

    const { data, error } = await query
    if (error) throw new Error(`My Events query failed: ${error.message}`)
    events = data ?? []
  } else if (isFriendsCreated) {
    const creatorIds = await getFriendAndFofUserIds(supabase, admin, user!.id)

    if (creatorIds.length > 0) {
      let query = supabase
        .from('events')
        .select('*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)')
        .in('created_by', creatorIds)
        .gte('date', new Date().toISOString())
        .order('date', { ascending: true })
        .limit(50)

      if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods)
      if (venues.length > 0) query = query.in('venue_name', venues)

      const { data } = await query
      events = data ?? []
    }
  } else {
    let query = supabase
      .from('events')
      .select('*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)')
      .gte('date', new Date().toISOString())
      .order('date', { ascending: true })
      .limit(50)

    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods)
    if (venues.length > 0) query = query.in('venue_name', venues)
    if (sources.length > 0) query = query.in('source', sources)
    query = query.or('source.neq.nyc_gov,neighborhood.not.is.null')

    const { data } = await query
    events = data ?? []
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eventIds = events.map((e: any) => e.id)

  // Fetch current user's interests and friend interests in parallel
  const [{ data: interests }, friendInterestResult] = await Promise.all([
    eventIds.length > 0
      ? supabase
          .from('event_interests')
          .select('event_id, status')
          .eq('user_id', user!.id)
          .in('event_id', eventIds)
      : Promise.resolve({ data: [] }),
    (async () => {
      if (eventIds.length === 0) return {}

      const { data: friendships } = await supabase
        .from('friendships')
        .select('requester_id, addressee_id')
        .or(`requester_id.eq.${user!.id},addressee_id.eq.${user!.id}`)
        .eq('status', 'accepted')

      const friendIds = ((friendships ?? []) as FriendshipRow[]).map(f =>
        f.requester_id === user!.id ? f.addressee_id : f.requester_id
      )

      if (friendIds.length === 0) return {}

      const { data: friendInterests } = await supabase
        .from('event_interests')
        .select('event_id, status, user:users(id,name,profile_photo_url)')
        .in('user_id', friendIds)
        .in('event_id', eventIds)

      const map: Record<string, FriendAttendee[]> = {}
      for (const row of ((friendInterests ?? []) as unknown as FriendInterestRow[])) {
        if (!map[row.event_id]) map[row.event_id] = []
        if (row.user) {
          map[row.event_id].push({
            id: row.user.id,
            name: row.user.name,
            photoUrl: row.user.profile_photo_url,
            status: row.status,
          })
        }
      }
      return map
    })(),
  ])

  const interestMap: Record<string, 'going' | 'interested'> = {}
  interests?.forEach((i) => { interestMap[i.event_id] = i.status })

  const friendActivityMap = friendInterestResult as Record<string, FriendAttendee[]>

  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-[#F2F2F5]">Explore</h1>
        <CreateEventForm />
      </div>
      <div className="space-y-2">
        <NeighborhoodFilter neighborhoods={APPROVED_NEIGHBORHOODS} selected={neighborhoods} />
        <VenueFilter venues={POPULAR_VENUES} selected={venues} />
        <SourceFilter selected={sources} />
      </div>
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {events?.length === 0 && (
          <div className="col-span-full text-center py-20">
            <p className="text-[#52525C] text-sm">
              {isMyEvents
                ? "You haven't added any upcoming events yet."
                : isFriendsCreated
                ? 'No events from friends yet.'
                : 'No upcoming events found.'}
            </p>
          </div>
        )}
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {events.map((event: any) => {
          const creator = event.creator && event.source === 'user_created' && event.created_by !== user!.id
            ? { id: event.creator.id, name: event.creator.name, photoUrl: event.creator.profile_photo_url }
            : null
          const series = event.series
            ? { id: event.series.id, name: event.series.name, cadence: event.series.cadence as string | null }
            : null
          return (
            <EventCard
              key={event.id}
              event={event}
              userInterest={interestMap[event.id] ?? null}
              creator={creator}
              friendActivity={friendActivityMap[event.id] ?? []}
              series={series}
            />
          )
        })}
      </div>
    </main>
  )
}
