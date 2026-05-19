import Image from 'next/image'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Event } from '@/types/database'

type EventWithStatus = Event & { status: 'going' | 'interested' }

export default async function FriendProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) redirect('/auth/login')

  // Verify they are actually a friend
  const { data: friendship } = await supabase
    .from('friendships')
    .select('id')
    .or(`and(requester_id.eq.${me.id},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${me.id})`)
    .eq('status', 'accepted')
    .maybeSingle()

  if (!friendship) notFound()

  const [{ data: profile }, { data: interestsData }] = await Promise.all([
    supabase
      .from('users')
      .select('id, name, email, bio, profile_photo_url')
      .eq('id', id)
      .single(),
    supabase
      .from('event_interests')
      .select('status, event:events(id,title,description,date,venue_name,borough,cover_image_url,external_url,source,created_at)')
      .eq('user_id', id)
      .order('created_at', { ascending: false }),
  ])

  if (!profile) notFound()

  const events = (interestsData ?? [])
    .filter((r) => r.event !== null)
    .map((r) => ({ ...(r.event as unknown as Event), status: r.status as 'going' | 'interested' }))

  const going = events.filter((e) => e.status === 'going')
  const interested = events.filter((e) => e.status === 'interested')

  const initial = profile.name.charAt(0).toUpperCase()

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-10">
      <Link href="/friends" className="text-sm text-gray-500 hover:text-gray-900">← Back to friends</Link>

      <div className="flex items-center gap-4">
        <div className="relative h-16 w-16 overflow-hidden rounded-full bg-gray-200 flex items-center justify-center shrink-0">
          {profile.profile_photo_url ? (
            <Image src={profile.profile_photo_url} alt={profile.name} fill className="object-cover" unoptimized />
          ) : (
            <span className="text-xl font-medium text-gray-600">{initial}</span>
          )}
        </div>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{profile.name}</h1>
          {profile.bio && <p className="text-sm text-gray-500 mt-1">{profile.bio}</p>}
        </div>
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-gray-500">{profile.name} hasn't marked any events yet.</p>
      ) : (
        <div className="space-y-8">
          {going.length > 0 && (
            <section>
              <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">Going ({going.length})</h2>
              <EventList events={going} />
            </section>
          )}
          {interested.length > 0 && (
            <section>
              <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">Interested ({interested.length})</h2>
              <EventList events={interested} />
            </section>
          )}
        </div>
      )}
    </main>
  )
}

function EventList({ events }: { events: EventWithStatus[] }) {
  return (
    <ul className="space-y-2">
      {events.map((event) => (
        <li key={event.id} className="rounded-lg border border-gray-200 px-4 py-3">
          <p className="text-sm font-medium text-gray-900">{event.title}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {new Date(event.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </p>
          <p className="text-xs text-gray-500">{event.venue_name} · {event.borough}</p>
          {event.external_url && (
            <a
              href={event.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-gray-900 underline mt-1 inline-block hover:text-gray-600"
            >
              View event
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}
