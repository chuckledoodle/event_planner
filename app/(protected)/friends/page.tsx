import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getFriendAndFofUserIds, getClosenessMap } from '@/lib/friend-graph'
import type { FriendActivityEvent } from '@/components/friends/friend-calendar'
import FriendsActivityView from '@/components/friends/friends-activity-view'
import type { OwnEvent } from '@/components/friends/event-pin-map'
import CreateEventForm from '@/app/(protected)/explore/_components/create-event-form'

type FriendshipRow = {
  id: string
  requester_id: string
  addressee_id: string
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null
  addressee: { id: string; name: string; email: string; profile_photo_url: string | null } | null
}

type ActivityRow = {
  status: string
  user_id: string
  user: { id: string; name: string; profile_photo_url: string | null } | null
  event: {
    id: string
    title: string
    date: string
    venue_name: string
    borough: string | null
    neighborhood: string | null
    latitude: number | null
    longitude: number | null
    external_url: string | null
    source: string
    created_by: string | null
    creator: { id: string; name: string; profile_photo_url: string | null } | null
    series: { id: string; name: string; cadence: string | null } | null
  } | null
}

export default async function FriendsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: acceptedData } = await supabase
    .from('friendships')
    .select('id, requester_id, addressee_id, requester:users!requester_id(id,name,email,profile_photo_url), addressee:users!addressee_id(id,name,email,profile_photo_url)')
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .eq('status', 'accepted')

  const friends = ((acceptedData as unknown as FriendshipRow[]) ?? []).map((f) => ({
    ...(f.requester_id === user.id ? f.addressee! : f.requester!),
  }))

  // Always fetch my own interests — used both to badge friend-attended events
  // AND to surface events I RSVPed to with no friend attendance yet.
  const { data: myInterestData } = await supabase
    .from('event_interests')
    .select('status, event:events(id,title,date,venue_name,neighborhood,latitude,longitude,external_url,source)')
    .eq('user_id', user.id)

  type MyInterestRow = {
    status: string
    event: {
      id: string
      title: string
      date: string
      venue_name: string
      neighborhood: string | null
      latitude: number | null
      longitude: number | null
      external_url: string | null
      source: string
    } | null
  }

  const myInterests = ((myInterestData ?? []) as unknown as MyInterestRow[])
    .filter(r => r.event !== null)

  const userInterestsByEventId: Record<string, 'going' | 'interested'> = Object.fromEntries(
    myInterests.map(r => [r.event!.id, r.status as 'going' | 'interested'])
  )

  let activityEvents: FriendActivityEvent[] = []

  if (friends.length > 0) {
    const admin = createAdminClient()
    const { friendIds, fofIds } = await getFriendAndFofUserIds(supabase, admin, user.id)
    const friendIdSet = new Set(friendIds)
    const allUserIds = [...friendIds, ...fofIds]

    // Closeness map: for each direct friend, count how many of my past-going
    // events they were also going to. Drives which friend becomes the primary
    // avatar on a multi-friend pin.
    const closenessByUserId = await getClosenessMap(supabase, user.id, friendIds)

    // Admin client needed: FOF interests are hidden from Alice by RLS
    const { data: activityData } = await admin
      .from('event_interests')
      .select('status, user_id, user:users(id,name,profile_photo_url), event:events(id,title,date,venue_name,borough,neighborhood,latitude,longitude,external_url,source,created_by,creator:users!created_by(id,name,profile_photo_url),series(id,name,cadence))')
      .in('user_id', allUserIds)

    activityEvents = ((activityData as unknown as ActivityRow[]) ?? [])
      .filter(r => r.event !== null && r.user !== null)
      .map(r => ({
        eventId: r.event!.id,
        title: r.event!.title,
        date: r.event!.date,
        venueName: r.event!.venue_name,
        borough: r.event!.borough,
        neighborhood: r.event!.neighborhood,
        latitude: r.event!.latitude,
        longitude: r.event!.longitude,
        externalUrl: r.event!.external_url,
        source: r.event!.source,
        status: r.status as 'going' | 'interested',
        friend: {
          id: r.user!.id,
          name: r.user!.name,
          profilePhotoUrl: r.user!.profile_photo_url,
          closeness: closenessByUserId.get(r.user_id) ?? 0,
        },
        creator: r.event!.creator
          ? { id: r.event!.creator.id, name: r.event!.creator.name, profilePhotoUrl: r.event!.creator.profile_photo_url }
          : null,
        series: r.event!.series ?? null,
        isFriend: friendIdSet.has(r.user_id),
      }))
  }

  // Events I RSVPed to with coords that no friend is also attending — these
  // wouldn't appear on the map at all without this pass.
  const activityIds = new Set(activityEvents.map(e => e.eventId))
  const myOwnEvents: OwnEvent[] = myInterests
    .filter(r => r.event!.latitude != null && r.event!.longitude != null && !activityIds.has(r.event!.id))
    .map(r => ({
      eventId: r.event!.id,
      title: r.event!.title,
      date: r.event!.date,
      venueName: r.event!.venue_name,
      neighborhood: r.event!.neighborhood,
      latitude: r.event!.latitude!,
      longitude: r.event!.longitude!,
      externalUrl: r.event!.external_url,
      source: r.event!.source,
    }))

  return (
    <main className="mx-auto max-w-4xl px-6 py-4 sm:py-10 space-y-6">
      <FriendsActivityView
        events={activityEvents}
        myOwnEvents={myOwnEvents}
        hasFriends={friends.length > 0}
        userInterestsByEventId={userInterestsByEventId}
      />
      <CreateEventForm variant="fab" />
    </main>
  )
}
