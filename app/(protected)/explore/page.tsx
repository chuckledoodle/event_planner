import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'
import { POPULAR_VENUES } from '@/lib/venues'
import Link from 'next/link'
import FiltersDrawer from './_components/filters-drawer'
import { MY_EVENTS_VALUE, FRIENDS_VALUE } from '@/lib/sources'
import { getTimeRangeBounds, isValidTimeRange, groupEventsBySection, type SectionKey } from '@/lib/time-ranges'
import { getFriendAndFofUserIds } from '@/lib/friend-graph'
import EventCard, { type FriendAttendee } from './_components/event-card'
import EventCardMobile from './_components/event-card-mobile'
import CreateEventForm from './_components/create-event-form'
import { classifyEvent, type EventCategory } from '@/lib/event-categories'

const SECTION_LIMIT = 15

type FriendshipRow = {
  requester_id: string
  addressee_id: string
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
    const { friendIds, fofIds } = await getFriendAndFofUserIds(supabase, admin, user!.id)
    const creatorIds = [...friendIds, ...fofIds]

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

  // ─── For You ───────────────────────────────────────────────────────────────
  // Only meaningful on the default view; hide when any filter/source override
  // is active because the section would otherwise be constrained by the same
  // filters and add noise.
  const isDefaultView = !isMyEvents && !isFriendsCreated && !timeRange &&
    neighborhoods.length === 0 && venues.length === 0 && sources.length === 0

  type ForYouEvent = (typeof events)[number] & { forYouScore: number }
  let forYouEvents: ForYouEvent[] = []

  if (isDefaultView && eventIds.length > 0) {
    // 1) FOF interests on current events (admin — RLS hides FOF interests)
    // 2) My all-time interests (any status/date) → derives category + neighborhood affinity
    const { friendIds: directFriendIds, fofIds } = await getFriendAndFofUserIds(supabase, admin, user!.id)
    const directFriendIdSet = new Set(directFriendIds)
    const fofIdSet = new Set(fofIds)
    const allSocialIds = [...directFriendIds, ...fofIds]

    const [fofInterestRes, myInterestsRes] = await Promise.all([
      allSocialIds.length > 0
        ? admin
            .from('event_interests')
            .select('event_id, user_id, status')
            .in('user_id', allSocialIds)
            .in('event_id', eventIds)
        : Promise.resolve({ data: [] as { event_id: string; user_id: string; status: 'going' | 'interested' }[] }),
      supabase
        .from('event_interests')
        .select('status, event:events(title, venue_name, source, neighborhood)')
        .eq('user_id', user!.id),
    ])

    // Affinity sets from my past engagement (any status counts as a signal)
    const myCategories = new Set<EventCategory>()
    const myNeighborhoods = new Set<string>()
    type PastInterestRow = { status: string; event: { title: string; venue_name: string; source: string | null; neighborhood: string | null } | null }
    for (const r of ((myInterestsRes.data ?? []) as unknown as PastInterestRow[])) {
      if (!r.event) continue
      myCategories.add(classifyEvent({ title: r.event.title, venueName: r.event.venue_name, source: r.event.source }))
      if (r.event.neighborhood) myNeighborhoods.add(r.event.neighborhood)
    }

    // Social tallies per event: split direct vs FOF, going vs interested
    type Tally = { directGoing: number; fofGoing: number; directInterested: number; fofInterested: number }
    const socialTallies: Record<string, Tally> = {}
    for (const r of ((fofInterestRes.data ?? []) as { event_id: string; user_id: string; status: 'going' | 'interested' }[])) {
      if (!socialTallies[r.event_id]) socialTallies[r.event_id] = { directGoing: 0, fofGoing: 0, directInterested: 0, fofInterested: 0 }
      const t = socialTallies[r.event_id]
      const isDirect = directFriendIdSet.has(r.user_id)
      const isFof = !isDirect && fofIdSet.has(r.user_id)
      if (r.status === 'going') { if (isDirect) t.directGoing++; else if (isFof) t.fofGoing++ }
      else if (r.status === 'interested') { if (isDirect) t.directInterested++; else if (isFof) t.fofInterested++ }
    }

    const now = Date.now()
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    function scoreEvent(e: any): number {
      // Exclude events I've already RSVP'd to — they aren't "For You" anymore
      if (interestMap[e.id]) return 0
      const t = socialTallies[e.id] ?? { directGoing: 0, fofGoing: 0, directInterested: 0, fofInterested: 0 }
      const social = t.directGoing * 8 + t.fofGoing * 3 + t.directInterested * 2 + t.fofInterested * 1
      const cat = classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source })
      const categoryBonus = myCategories.has(cat) ? 3 : 0
      const neighborhoodBonus = e.neighborhood && myNeighborhoods.has(e.neighborhood) ? 2 : 0
      const recencyBonus = new Date(e.date).getTime() - now < SEVEN_DAYS_MS ? 1 : 0
      return social + categoryBonus + neighborhoodBonus + recencyBonus
    }

    forYouEvents = events
      .map(e => ({ ...e, forYouScore: scoreEvent(e) }))
      .filter(e => e.forYouScore > 0)
      .sort((a, b) => b.forYouScore - a.forYouScore)
      .slice(0, 5)
  }

  // Signal-first score: floats events with friend attendance to the top.
  // Chronological order is preserved as tiebreak because groupEventsBySection
  // consumes the already-date-sorted list and Array.prototype.sort is stable.
  function friendSignalScore(eventId: string): number {
    const activity = friendActivityMap[eventId] ?? []
    let going = 0, interested = 0
    for (const a of activity) {
      if (a.status === 'going') going++
      else if (a.status === 'interested') interested++
    }
    return going * 3 + interested
  }

  const sections = groupEventsBySection(events).map(s => ({
    ...s,
    events: [...s.events].sort((a, b) => friendSignalScore(b.id) - friendSignalScore(a.id)),
  }))

  // Build base params (neighborhood/venue/source) to preserve in "See all" links
  const baseParams = new URLSearchParams()
  neighborhoods.forEach(n => baseParams.append('neighborhood', n))
  venues.forEach(v => baseParams.append('venue', v))
  sources.forEach(s => baseParams.set('source', s))

  function seeAllUrl(key: SectionKey): string {
    const p = new URLSearchParams(baseParams.toString())
    p.set('timeRange', key)
    return `/explore?${p}`
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function cardProps(event: any) {
    const creator = event.creator && event.source === 'user_created' && event.created_by !== user!.id
      ? { id: event.creator.id, name: event.creator.name, photoUrl: event.creator.profile_photo_url }
      : null
    const series = event.series
      ? { id: event.series.id, name: event.series.name, cadence: event.series.cadence as string | null }
      : null
    return {
      event,
      userInterest: interestMap[event.id] ?? null,
      creator,
      friendActivity: friendActivityMap[event.id] ?? [],
      series,
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function renderCard(event: any) {
    return <EventCard {...cardProps(event)} />
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function renderMobileCard(event: any) {
    return <EventCardMobile {...cardProps(event)} />
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-4 sm:px-6 sm:py-8">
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
          {forYouEvents.length > 0 && (
            <section>
              <div className="flex flex-col gap-1 mb-5 sm:flex-row sm:items-baseline sm:gap-2">
                <h2 className="font-display text-2xl text-[#F2F2F5]">For You</h2>
                <span className="text-xs text-[#52525C]">Picked based on your friends and past events</span>
              </div>
              <div className="flex flex-col gap-3 sm:hidden">
                {forYouEvents.map((event) => (
                  <div key={`fy-m-${event.id}`}>{renderMobileCard(event)}</div>
                ))}
              </div>
              <div className="hidden sm:flex overflow-x-auto gap-4 pb-3 -mx-6 px-6 no-scrollbar">
                {forYouEvents.map((event) => (
                  <div key={`fy-${event.id}`} className="shrink-0 w-72">
                    {renderCard(event)}
                  </div>
                ))}
              </div>
            </section>
          )}
          {sections.filter(s => isMyEvents || isFriendsCreated || s.key !== 'later').map(({ key, label, events: sectionEvents }) => {
            const overflow = key !== 'later' && sectionEvents.length > SECTION_LIMIT
            const visible = overflow ? sectionEvents.slice(0, SECTION_LIMIT) : sectionEvents
            return (
              <section key={key}>
                <h2 className="font-display text-2xl text-[#F2F2F5] mb-5">{label}</h2>
                <div className="flex flex-col gap-3 sm:hidden">
                  {visible.map((event) => (
                    <div key={`m-${event.id}`}>{renderMobileCard(event)}</div>
                  ))}
                  {overflow && (
                    <Link
                      href={seeAllUrl(key)}
                      className="rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 flex items-center justify-between active:bg-brand/5 transition-colors"
                    >
                      <span className="text-brand text-sm font-semibold">See all {label}</span>
                      <span className="text-[#52525C] text-xs">+{sectionEvents.length - SECTION_LIMIT} more</span>
                    </Link>
                  )}
                </div>
                <div className="hidden sm:flex overflow-x-auto gap-4 pb-3 -mx-6 px-6 no-scrollbar">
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
