import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'
import { POPULAR_VENUES } from '@/lib/venues'
import Link from 'next/link'
import FiltersDrawer from './_components/filters-drawer'
import { MY_EVENTS_VALUE, FRIENDS_VALUE } from '@/lib/sources'
import { getTimeRangeBounds, isValidTimeRange, groupEventsBySection, type SectionKey } from '@/lib/time-ranges'
import EventCard, { type FriendAttendee } from './_components/event-card'
import CreateEventForm from './_components/create-event-form'

const SECTION_LIMIT = 15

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
  searchParams: Promise<{ neighborhood?: string | string[]; venue?: string | string[]; source?: string | string[]; timeRange?: string; dateFrom?: string; dateTo?: string }>
}) {
  const { neighborhood: neighborhoodParam, venue: venueParam, source: sourceParam, timeRange: timeRangeParam, dateFrom: dateFromParam, dateTo: dateToParam } = await searchParams
  const neighborhoods = parseMulti(neighborhoodParam)
  const venues = parseMulti(venueParam)
  const sources = parseMulti(sourceParam)
  const timeRange = typeof timeRangeParam === 'string' ? timeRangeParam : ''
  const dateFrom = typeof dateFromParam === 'string' ? dateFromParam : ''
  const dateTo = typeof dateToParam === 'string' ? dateToParam : ''
  const isMyEvents = sources.includes(MY_EVENTS_VALUE)
  const isFriendsCreated = sources.includes(FRIENDS_VALUE)

  const dateBounds = isValidTimeRange(timeRange)
    ? getTimeRangeBounds(timeRange)
    : timeRange === 'custom' && dateFrom && dateTo && dateFrom <= dateTo
    ? { start: new Date(dateFrom).toISOString(), end: new Date(dateTo + 'T23:59:59').toISOString() }
    : { start: new Date().toISOString(), end: null as string | null }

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
      .gte('date', dateBounds.start)
      .order('date', { ascending: true })
      .limit(75)

    if (dateBounds.end) query = query.lte('date', dateBounds.end)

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
        .gte('date', dateBounds.start)
        .order('date', { ascending: true })
        .limit(75)

      if (dateBounds.end) query = query.lte('date', dateBounds.end)
      if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods)
      if (venues.length > 0) query = query.in('venue_name', venues)

      const { data } = await query
      events = data ?? []
    }
  } else if (timeRange) {
    // Time range filter active — single bounded query
    let query = supabase
      .from('events')
      .select('*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)')
      .gte('date', dateBounds.start)
      .order('date', { ascending: true })
      .limit(75)

    if (dateBounds.end) query = query.lte('date', dateBounds.end)
    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods)
    if (venues.length > 0) query = query.in('venue_name', venues)
    if (sources.length > 0) query = query.in('source', sources)
    query = query.or('source.neq.nyc_gov,neighborhood.not.is.null')

    const { data } = await query
    events = data ?? []
  } else {
    // No time range filter — fetch each section in parallel so one busy section
    // can't exhaust the limit before the others are fetched
    const now = new Date().toISOString()
    const thisWeekBounds = getTimeRangeBounds('this_week')
    const thisWeekendBounds = getTimeRangeBounds('this_weekend')
    const nextWeekBounds = getTimeRangeBounds('next_week')
    const SELECT = '*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)'
    const PER_SECTION = SECTION_LIMIT + 5 // fetch a few extra so "See all" count is meaningful

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const applyFilters = (q: any) => {
      if (neighborhoods.length > 0) q = q.in('neighborhood', neighborhoods)
      if (venues.length > 0) q = q.in('venue_name', venues)
      if (sources.length > 0) q = q.in('source', sources)
      return q.or('source.neq.nyc_gov,neighborhood.not.is.null')
    }

    const base = (start: string, end: string | null) => {
      let q = supabase.from('events').select(SELECT).gte('date', start).order('date', { ascending: true }).limit(PER_SECTION)
      if (end) q = q.lte('date', end)
      return applyFilters(q)
    }

    const [r1, r2, r3] = await Promise.all([
      base(now, thisWeekBounds.end),
      base(thisWeekendBounds.start, thisWeekendBounds.end),
      base(nextWeekBounds.start, nextWeekBounds.end),
    ])

    // Merge and deduplicate (this_week and this_weekend queries overlap on Sat/Sun)
    const seen = new Set<string>()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events = [...(r1.data ?? []), ...(r2.data ?? []), ...(r3.data ?? [])].filter((e: any) => {
      if (seen.has(e.id)) return false
      seen.add(e.id)
      return true
    })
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
  const sections = groupEventsBySection(events)

  // Build base params (neighborhood/venue/source) to preserve in "See all" links
  const baseParams = new URLSearchParams()
  neighborhoods.forEach(n => baseParams.append('neighborhood', n))
  venues.forEach(v => baseParams.append('venue', v))
  sources.forEach(s => baseParams.set('source', s))

  function seeAllUrl(key: SectionKey): string {
    const p = new URLSearchParams(baseParams.toString())
    p.set('timeRange', key)
    return `/discover?${p}`
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function renderCard(event: any) {
    const creator = event.creator && event.source === 'user_created' && event.created_by !== user!.id
      ? { id: event.creator.id, name: event.creator.name, photoUrl: event.creator.profile_photo_url }
      : null
    const series = event.series
      ? { id: event.series.id, name: event.series.name, cadence: event.series.cadence as string | null }
      : null
    return (
      <EventCard
        event={event}
        userInterest={interestMap[event.id] ?? null}
        creator={creator}
        friendActivity={friendActivityMap[event.id] ?? []}
        series={series}
      />
    )
  }

  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-[#F2F2F5]">Explore</h1>
        <div className="flex items-center gap-3">
          <FiltersDrawer
            neighborhoods={APPROVED_NEIGHBORHOODS}
            venues={POPULAR_VENUES}
            selectedNeighborhoods={neighborhoods}
            selectedVenues={venues}
            selectedSources={sources}
            selectedTimeRange={timeRange}
            selectedDateFrom={dateFrom}
            selectedDateTo={dateTo}
          />
          <CreateEventForm />
        </div>
      </div>

      {events.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-[#52525C] text-sm">
            {isMyEvents
              ? "You haven't added any upcoming events yet."
              : isFriendsCreated
              ? 'No events from friends yet.'
              : 'No upcoming events found.'}
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {sections.filter(s => s.key !== 'later').map(({ key, label, events: sectionEvents }) => {
            const overflow = key !== 'later' && sectionEvents.length > SECTION_LIMIT
            const visible = overflow ? sectionEvents.slice(0, SECTION_LIMIT) : sectionEvents
            return (
              <section key={key}>
                <h2 className="font-display text-2xl text-[#F2F2F5] mb-5">{label}</h2>
                <div className="flex overflow-x-auto gap-4 pb-3 -mx-6 px-6 no-scrollbar">
                  {visible.map((event) => (
                    <div key={event.id} className="shrink-0 w-64">
                      {renderCard(event)}
                    </div>
                  ))}
                  {overflow && (
                    <Link
                      href={seeAllUrl(key)}
                      className="shrink-0 w-44 rounded-2xl border border-white/8 bg-[#0F1523] flex flex-col items-center justify-center gap-2 hover:border-brand/40 hover:bg-brand/5 transition-colors"
                    >
                      <span className="text-brand text-sm font-semibold">See all</span>
                      <span className="text-[#52525C] text-xs">+{sectionEvents.length - SECTION_LIMIT} more</span>
                    </Link>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </main>
  )
}
