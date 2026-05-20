import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import FofCalendar, { type FofActivityEvent } from '@/components/friends/fof-calendar'

type FriendshipRow = {
  requester_id: string
  addressee_id: string
  requester: { id: string; name: string; profile_photo_url: string | null } | null
  addressee: { id: string; name: string; profile_photo_url: string | null } | null
}

type AllowlistRow = {
  granting_user_id: string
  visible_user_id: string
  visible_user: { id: string; name: string; profile_photo_url: string | null } | null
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
    external_url: string | null
    source: string
    created_by: string | null
    creator: { id: string; name: string; profile_photo_url: string | null } | null
  } | null
}

type MutualFriend = { id: string; name: string; profilePhotoUrl: string | null }

export default async function FriendsOfFriendsPage() {
  const supabase = await createClient()
  const admin = createAdminClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  // Step 1: Get my accepted friends with profiles
  const { data: myFriendshipData } = await supabase
    .from('friendships')
    .select('requester_id, addressee_id, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .eq('status', 'accepted')

  const myFriendships = (myFriendshipData as unknown as FriendshipRow[]) ?? []
  const myFriendIds = myFriendships.map(f => f.requester_id === user.id ? f.addressee_id : f.requester_id)

  const myFriendProfileMap = new Map<string, MutualFriend>()
  for (const f of myFriendships) {
    const friendId = f.requester_id === user.id ? f.addressee_id : f.requester_id
    const profile = f.requester_id === user.id ? f.addressee : f.requester
    if (profile) myFriendProfileMap.set(friendId, { id: profile.id, name: profile.name, profilePhotoUrl: profile.profile_photo_url })
  }

  if (myFriendIds.length === 0) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-xl font-semibold text-gray-900 mb-6">Friends of Friends</h1>
        <p className="text-sm text-gray-500 text-center py-12">Add friends first to discover their network here.</p>
      </main>
    )
  }

  // Step 2: Get all allowlist entries made by my friends (admin bypasses RLS)
  const { data: allowlistData } = await admin
    .from('fof_allowlist')
    .select('granting_user_id, visible_user_id, visible_user:users!visible_user_id(id,name,profile_photo_url)')
    .in('granting_user_id', myFriendIds)

  const allowlistRows = (allowlistData as unknown as AllowlistRow[]) ?? []

  // Part 1: rows where I am the visible_user → I can see the granting friend's other friends
  const part1Rows = allowlistRows.filter(r => r.visible_user_id === user.id)
  // Part 2: rows where someone else was made visible → I can see them directly
  const part2Rows = allowlistRows.filter(r => r.visible_user_id !== user.id && !myFriendIds.includes(r.visible_user_id) && r.visible_user_id !== user.id)

  // fofUserMap: fofUserId → { profile, mutualFriends[] }
  type FofEntry = { id: string; name: string; profilePhotoUrl: string | null; mutualFriends: MutualFriend[] }
  const fofMap = new Map<string, FofEntry>()

  function addFofUser(fofId: string, profile: { id: string; name: string; profile_photo_url: string | null }, mutualFriend: MutualFriend) {
    if (fofId === user!.id || myFriendIds.includes(fofId)) return
    if (!fofMap.has(fofId)) {
      fofMap.set(fofId, { id: fofId, name: profile.name, profilePhotoUrl: profile.profile_photo_url, mutualFriends: [] })
    }
    const entry = fofMap.get(fofId)!
    if (!entry.mutualFriends.find(mf => mf.id === mutualFriend.id)) {
      entry.mutualFriends.push(mutualFriend)
    }
  }

  // Handle Part 2: direct visible users
  for (const row of part2Rows) {
    const mutualFriend = myFriendProfileMap.get(row.granting_user_id)
    if (mutualFriend && row.visible_user) {
      addFofUser(row.visible_user_id, row.visible_user, mutualFriend)
    }
  }

  // Handle Part 1: get granting friends' other friends
  const part1GrantingIds = [...new Set(part1Rows.map(r => r.granting_user_id))]

  if (part1GrantingIds.length > 0) {
    const { data: grantingFriendshipsData } = await admin
      .from('friendships')
      .select('requester_id, addressee_id, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
      .or(`requester_id.in.(${part1GrantingIds.join(',')}),addressee_id.in.(${part1GrantingIds.join(',')})`)
      .eq('status', 'accepted')

    for (const f of (grantingFriendshipsData as unknown as FriendshipRow[]) ?? []) {
      const grantingId = part1GrantingIds.includes(f.requester_id) ? f.requester_id : f.addressee_id
      const fofProfile = grantingId === f.requester_id ? f.addressee : f.requester
      if (!fofProfile) continue
      const mutualFriend = myFriendProfileMap.get(grantingId)
      if (!mutualFriend) continue
      addFofUser(fofProfile.id, fofProfile, mutualFriend)
    }
  }

  const fofUserIds = [...fofMap.keys()]

  if (fofUserIds.length === 0) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-xl font-semibold text-gray-900 mb-6">Friends of Friends</h1>
        <p className="text-sm text-gray-500 text-center py-12">
          No friends-of-friends yet. Ask your friends to enable FOF access on their Friends page.
        </p>
      </main>
    )
  }

  // Step 3: Get event interests for all FOF users
  const { data: activityData } = await supabase
    .from('event_interests')
    .select('status, user_id, user:users(id,name,profile_photo_url), event:events(id,title,date,venue_name,borough,external_url,source,created_by,creator:users!created_by(id,name,profile_photo_url))')
    .in('user_id', fofUserIds)

  const activityEvents: FofActivityEvent[] = ((activityData as unknown as ActivityRow[]) ?? [])
    .filter(r => r.event !== null && r.user !== null)
    .flatMap(r => {
      const fofEntry = fofMap.get(r.user_id)
      if (!fofEntry) return []
      return [{
        eventId: r.event!.id,
        title: r.event!.title,
        date: r.event!.date,
        venueName: r.event!.venue_name,
        borough: r.event!.borough,
        externalUrl: r.event!.external_url,
        source: r.event!.source,
        status: r.status as 'going' | 'interested',
        fofUser: { id: fofEntry.id, name: fofEntry.name, profilePhotoUrl: fofEntry.profilePhotoUrl },
        mutualFriends: fofEntry.mutualFriends,
        creator: r.event!.creator
          ? { id: r.event!.creator.id, name: r.event!.creator.name, profilePhotoUrl: r.event!.creator.profile_photo_url }
          : null,
      }]
    })

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-6">
      <h1 className="text-xl font-semibold text-gray-900">Friends of Friends</h1>
      <p className="text-sm text-gray-500">
        Events your friends&apos; network is interested in. Mutual friend shown on each entry.
      </p>
      <FofCalendar events={activityEvents} />
    </main>
  )
}
