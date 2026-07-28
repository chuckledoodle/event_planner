import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getFriendAndFofUserIds } from '@/lib/friend-graph'
import EmailSearch from '@/components/friends/email-search'
import PendingRequests from '@/components/friends/pending-requests'
import FriendsList from '@/components/friends/friends-list'
import InviteLink from '@/components/friends/invite-link'
import TabNav, { type Tab } from '@/components/friends/tab-nav'
import type { FriendActivityEvent } from '@/components/friends/friend-calendar'
import FriendsActivityView from '@/components/friends/friends-activity-view'
import MyPlansCalendar, { type MyPlanEvent } from '@/components/friends/my-plans-calendar'

type FriendshipRow = {
  id: string
  requester_id: string
  addressee_id: string
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null
  addressee: { id: string; name: string; email: string; profile_photo_url: string | null } | null
}

type PendingRow = {
  id: string
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null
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

type PlanRow = {
  status: string
  event: {
    id: string
    title: string
    date: string
    venue_name: string
    borough: string | null
    external_url: string | null
    source: string
  } | null
}

export default async function FriendsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const activeTab: Tab = tab === 'friends' ? 'friends' : tab === 'my-plans' ? 'my-plans' : 'activity'

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: acceptedData }, { data: pendingData }] = await Promise.all([
    supabase
      .from('friendships')
      .select('id, requester_id, addressee_id, requester:users!requester_id(id,name,email,profile_photo_url), addressee:users!addressee_id(id,name,email,profile_photo_url)')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .eq('status', 'accepted'),
    supabase
      .from('friendships')
      .select('id, requester:users!requester_id(id,name,email,profile_photo_url)')
      .eq('addressee_id', user.id)
      .eq('status', 'pending'),
  ])

  const friends = ((acceptedData as unknown as FriendshipRow[]) ?? []).map((f) => ({
    ...(f.requester_id === user.id ? f.addressee! : f.requester!),
  }))

  const pendingRequests = ((pendingData as unknown as PendingRow[]) ?? [])
    .filter((r) => r.requester !== null)
    .map((r) => ({ id: r.id, requester: r.requester! }))

  let activityEvents: FriendActivityEvent[] = []
  let userInterestsByEventId: Record<string, 'going' | 'interested'> = {}
  let myPlans: MyPlanEvent[] = []

  if (activeTab === 'my-plans') {
    const { data: planData } = await supabase
      .from('event_interests')
      .select('status, event:events(id,title,date,venue_name,borough,external_url,source)')
      .eq('user_id', user.id)
      .order('event(date)', { ascending: true })

    myPlans = ((planData as unknown as PlanRow[]) ?? [])
      .filter(r => r.event !== null)
      .map(r => ({
        eventId: r.event!.id,
        title: r.event!.title,
        date: r.event!.date,
        venueName: r.event!.venue_name,
        borough: r.event!.borough,
        externalUrl: r.event!.external_url,
        source: r.event!.source,
        status: r.status as 'going' | 'interested',
      }))
  }

  if (activeTab === 'activity' && friends.length > 0) {
    const admin = createAdminClient()
    const { friendIds, fofIds } = await getFriendAndFofUserIds(supabase, admin, user.id)
    const friendIdSet = new Set(friendIds)
    const allUserIds = [...friendIds, ...fofIds]

    // Closeness map: for each direct friend, count how many of my past-going
    // events they were also going to. Drives which friend becomes the primary
    // avatar on a multi-friend pin.
    const closenessByUserId = new Map<string, number>()
    const nowIso = new Date().toISOString()
    const { data: mineGoing } = await supabase
      .from('event_interests')
      .select('event_id, event:events(date)')
      .eq('user_id', user.id)
      .eq('status', 'going')
    type MinePastRow = { event_id: string; event: { date: string } | null }
    const myPastGoingEventIds = ((mineGoing ?? []) as unknown as MinePastRow[])
      .filter(r => r.event && r.event.date < nowIso)
      .map(r => r.event_id)

    if (myPastGoingEventIds.length > 0 && friendIds.length > 0) {
      const { data: overlap } = await supabase
        .from('event_interests')
        .select('user_id')
        .in('user_id', friendIds)
        .in('event_id', myPastGoingEventIds)
        .eq('status', 'going')
      for (const row of (overlap ?? []) as { user_id: string }[]) {
        closenessByUserId.set(row.user_id, (closenessByUserId.get(row.user_id) ?? 0) + 1)
      }
    }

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

    if (activityEvents.length > 0) {
      const eventIds = [...new Set(activityEvents.map(e => e.eventId))]
      const { data: myInterestData } = await supabase
        .from('event_interests')
        .select('event_id, status')
        .eq('user_id', user.id)
        .in('event_id', eventIds)

      userInterestsByEventId = Object.fromEntries(
        (myInterestData ?? []).map(r => [r.event_id as string, r.status as 'going' | 'interested'])
      )
    }
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-6">
      <h1 className="text-xl font-bold text-[#F2F2F5]">Friends</h1>

      <TabNav activeTab={activeTab} />

      {activeTab === 'friends' ? (
        <div className="space-y-10">
          <section>
            <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-3">Add by email</h2>
            <EmailSearch />
          </section>

          <section>
            <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-2">Invite link</h2>
            <p className="text-sm text-[#52525C] mb-3">Share with friends to connect instantly.</p>
            <InviteLink />
          </section>

          {pendingRequests.length > 0 && <PendingRequests requests={pendingRequests} />}

          <section>
            <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-2">
              Your friends ({friends.length})
            </h2>
            <p className="text-xs text-[#52525C] mb-3">
              Toggle <span className="text-[#8E8E98] font-medium">Share</span> to let a friend see your network&apos;s activity.
            </p>
            <FriendsList friends={friends} />
          </section>

          <section className="border-t border-white/8 pt-6">
            <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1">Block list</h2>
            <p className="text-xs text-[#52525C] mb-4">Blocked users cannot find you or see your activity.</p>
            <p className="text-sm text-[#52525C] text-center py-6 rounded-xl border border-white/6 bg-white/[0.02]">
              No blocked users.
            </p>
          </section>
        </div>
      ) : activeTab === 'my-plans' ? (
        <MyPlansCalendar events={myPlans} />
      ) : (
        <FriendsActivityView events={activityEvents} hasFriends={friends.length > 0} userInterestsByEventId={userInterestsByEventId} />
      )}
    </main>
  )
}
