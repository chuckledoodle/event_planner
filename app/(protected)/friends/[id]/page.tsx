import Image from 'next/image'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Event } from '@/types/database'
import SendFriendRequestButton from './_components/send-friend-request-button'

type EventWithStatus = Event & { status: 'going' | 'interested' }

type SharedEvent = {
  id: string
  title: string
  date: string
  venue_name: string
  borough: string | null
  external_url: string | null
}

type MutualFriend = {
  id: string
  name: string
  profile_photo_url: string | null
}

type RequestStatus =
  | { kind: 'none' }
  | { kind: 'sent' }
  | { kind: 'received'; friendshipId: string }

function Avatar({ name, photoUrl, size }: { name: string; photoUrl: string | null; size: 'sm' | 'lg' }) {
  const dim = size === 'lg' ? 'h-16 w-16 text-xl' : 'h-9 w-9 text-sm'
  return (
    <div className={`relative overflow-hidden rounded-full bg-white/10 flex items-center justify-center shrink-0 ring-2 ring-white/8 ${dim}`}>
      {photoUrl ? (
        <Image src={photoUrl} alt={name} fill className="object-cover" unoptimized />
      ) : (
        <span className="font-bold text-[#8E8E98]">{name.charAt(0).toUpperCase()}</span>
      )}
    </div>
  )
}

function EventList({ events }: { events: EventWithStatus[] }) {
  return (
    <ul className="space-y-2">
      {events.map((event) => (
        <li key={event.id} className="rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 hover:border-white/12 transition-colors">
          <p className="text-sm font-semibold text-[#F2F2F5]">{event.title}</p>
          <p className="text-xs text-[#8E8E98] mt-0.5">
            {new Date(event.date).toLocaleDateString('en-US', {
              weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            })}
          </p>
          <p className="text-xs text-[#52525C]">
            {event.venue_name}{event.borough ? ` · ${event.borough}` : ''}
          </p>
          {event.external_url && (
            <a href={event.external_url} target="_blank" rel="noopener noreferrer"
              className="text-xs text-brand hover:text-[#2D6EC9] transition-colors mt-1.5 inline-block">
              View event ↗
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}

function SharedEventList({ events }: { events: SharedEvent[] }) {
  return (
    <ul className="space-y-2">
      {events.map((event) => (
        <li key={event.id} className="rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 hover:border-white/12 transition-colors">
          <p className="text-sm font-semibold text-[#F2F2F5]">{event.title}</p>
          <p className="text-xs text-[#8E8E98] mt-0.5">
            {new Date(event.date).toLocaleDateString('en-US', {
              weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            })}
          </p>
          <p className="text-xs text-[#52525C]">
            {event.venue_name}{event.borough ? ` · ${event.borough}` : ''}
          </p>
          {event.external_url && (
            <a href={event.external_url} target="_blank" rel="noopener noreferrer"
              className="text-xs text-brand hover:text-[#2D6EC9] transition-colors mt-1.5 inline-block">
              View event ↗
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}

export default async function FriendProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) redirect('/auth/login')

  const { data: profile } = await supabase
    .from('users')
    .select('id, name, bio, profile_photo_url')
    .eq('id', id)
    .single()

  if (!profile) notFound()

  const { data: directFriendship } = await supabase
    .from('friendships')
    .select('id')
    .or(`and(requester_id.eq.${me.id},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${me.id})`)
    .eq('status', 'accepted')
    .maybeSingle()

  // ── Direct friend view ──────────────────────────────────────────────────────
  if (directFriendship) {
    const { data: interestsData } = await supabase
      .from('event_interests')
      .select('status, event:events(id,title,description,date,venue_name,borough,cover_image_url,external_url,source,created_at)')
      .eq('user_id', id)
      .order('created_at', { ascending: false })

    const events = ((interestsData ?? []) as unknown as { status: string; event: Event | null }[])
      .filter((r) => r.event !== null)
      .map((r) => ({ ...(r.event as Event), status: r.status as 'going' | 'interested' }))

    const going = events.filter((e) => e.status === 'going')
    const interested = events.filter((e) => e.status === 'interested')

    return (
      <main className="mx-auto max-w-lg px-6 py-10 space-y-8">
        <Link href="/friends" className="inline-flex items-center gap-1.5 text-sm text-[#52525C] hover:text-brand transition-colors">
          ← Back
        </Link>

        <div className="flex items-center gap-4">
          <Avatar name={profile.name} photoUrl={profile.profile_photo_url} size="lg" />
          <div>
            <h1 className="text-xl font-bold text-[#F2F2F5]">{profile.name}</h1>
            {profile.bio && <p className="text-sm text-[#8E8E98] mt-1">{profile.bio}</p>}
          </div>
        </div>

        {events.length === 0 ? (
          <p className="text-sm text-[#52525C] text-center py-12">
            {profile.name} hasn&apos;t marked any events yet.
          </p>
        ) : (
          <div className="space-y-8">
            {going.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-400 inline-block" />
                  Going ({going.length})
                </h2>
                <EventList events={going} />
              </section>
            )}
            {interested.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand inline-block" />
                  Interested ({interested.length})
                </h2>
                <EventList events={interested} />
              </section>
            )}
          </div>
        )}
      </main>
    )
  }

  // ── FoF view ────────────────────────────────────────────────────────────────

  // Find mutual friend: someone who is friends with both me and this person
  const [{ data: myFriendshipsData }, { data: theirFriendshipsData }] = await Promise.all([
    supabase
      .from('friendships')
      .select('requester_id, addressee_id')
      .or(`requester_id.eq.${me.id},addressee_id.eq.${me.id}`)
      .eq('status', 'accepted'),
    supabase
      .from('friendships')
      .select('requester_id, addressee_id, accepted_at, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
      .or(`requester_id.eq.${id},addressee_id.eq.${id}`)
      .eq('status', 'accepted'),
  ])

  type TheirFriendshipRow = {
    requester_id: string
    addressee_id: string
    accepted_at: string | null
    requester: MutualFriend | null
    addressee: MutualFriend | null
  }

  const myFriendIds = new Set(
    ((myFriendshipsData ?? []) as { requester_id: string; addressee_id: string }[]).map(f =>
      f.requester_id === me.id ? f.addressee_id : f.requester_id
    )
  )

  const mutualRow = ((theirFriendshipsData ?? []) as unknown as TheirFriendshipRow[]).find(f => {
    const otherId = f.requester_id === id ? f.addressee_id : f.requester_id
    return myFriendIds.has(otherId)
  })

  if (!mutualRow) notFound()

  const mutualFriend = (mutualRow.requester_id === id ? mutualRow.addressee : mutualRow.requester)!
  const friendsSince = mutualRow.accepted_at
    ? new Date(mutualRow.accepted_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : null

  // Check for an existing friend request between me and this FoF
  const { data: existingRequest } = await supabase
    .from('friendships')
    .select('id, status, requester_id')
    .or(`and(requester_id.eq.${me.id},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${me.id})`)
    .maybeSingle()

  let requestStatus: RequestStatus = { kind: 'none' }
  if (existingRequest) {
    if (existingRequest.status === 'pending' && existingRequest.requester_id === me.id) {
      requestStatus = { kind: 'sent' }
    } else if (existingRequest.status === 'pending') {
      requestStatus = { kind: 'received', friendshipId: existingRequest.id }
    }
  }

  // Shared events (going)
  // TODO: RLS is open for authenticated users (schema.sql line 145), so these queries
  // will work with real Supabase FoF IDs once FoF data is fetched from the DB instead
  // of mock-friend-activity.ts. Mock FoF IDs (e.g. 'other-chris') won't match real rows.
  const { data: myInterestData } = await supabase
    .from('event_interests')
    .select('event_id')
    .eq('user_id', me.id)
    .eq('status', 'going')

  const myGoingIds = (myInterestData ?? []).map(r => r.event_id as string)

  let sharedPast: SharedEvent[] = []
  let sharedFuture: SharedEvent[] = []

  if (myGoingIds.length > 0) {
    const { data: sharedData } = await supabase
      .from('event_interests')
      .select('event:events(id,title,date,venue_name,borough,external_url)')
      .eq('user_id', id)
      .eq('status', 'going')
      .in('event_id', myGoingIds)

    const now = new Date().toISOString()
    const events = ((sharedData ?? []) as unknown as { event: SharedEvent | null }[])
      .filter(r => r.event !== null)
      .map(r => r.event as SharedEvent)

    sharedPast   = events.filter(e => e.date < now).sort((a, b) => b.date.localeCompare(a.date))
    sharedFuture = events.filter(e => e.date >= now).sort((a, b) => a.date.localeCompare(b.date))
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-8">
      <Link href="/friends" className="inline-flex items-center gap-1.5 text-sm text-[#52525C] hover:text-brand transition-colors">
        ← Back
      </Link>

      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={profile.name} photoUrl={profile.profile_photo_url} size="lg" />
          <div>
            <h1 className="text-xl font-bold text-[#F2F2F5]">{profile.name}</h1>
            {profile.bio && <p className="text-sm text-[#8E8E98] mt-1">{profile.bio}</p>}
          </div>
        </div>
        {requestStatus.kind === 'none' && <SendFriendRequestButton addresseeId={id} />}
        {requestStatus.kind === 'sent' && (
          <span className="text-sm text-[#52525C]">Request sent</span>
        )}
        {requestStatus.kind === 'received' && (
          <form action="/api/accept-friend">
            <input type="hidden" name="friendship_id" value={requestStatus.friendshipId} />
            <button type="submit" className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-[#2D6EC9] transition-colors">
              Accept request
            </button>
          </form>
        )}
      </div>

      <section className="rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52525C]">Connected through</p>
        <div className="flex items-center gap-3">
          <Avatar name={mutualFriend.name} photoUrl={mutualFriend.profile_photo_url} size="sm" />
          <div>
            <Link href={`/friends/${mutualFriend.id}`} className="text-sm font-medium text-[#F2F2F5] hover:text-brand transition-colors">
              {mutualFriend.name}
            </Link>
            {friendsSince ? (
              <p className="text-xs text-[#52525C]">Friends since {friendsSince}</p>
            ) : (
              <p className="text-xs text-[#52525C]">Connected</p>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider">Going together</h2>
        {sharedFuture.length > 0 ? (
          <SharedEventList events={sharedFuture} />
        ) : (
          <p className="text-sm text-[#52525C]">No upcoming events in common.</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider">Went together</h2>
        {sharedPast.length > 0 ? (
          <SharedEventList events={sharedPast} />
        ) : (
          <p className="text-sm text-[#52525C]">No past events in common.</p>
        )}
      </section>
    </main>
  )
}
