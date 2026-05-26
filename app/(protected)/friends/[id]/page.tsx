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
      .select('id, name, bio, profile_photo_url')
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
    <main className="mx-auto max-w-lg px-6 py-10 space-y-8">
      <Link
        href="/friends"
        className="inline-flex items-center gap-1.5 text-sm text-[#52525C] hover:text-brand transition-colors"
      >
        ← Back
      </Link>

      <div className="flex items-center gap-4">
        <div className="relative h-16 w-16 overflow-hidden rounded-full bg-white/10 flex items-center justify-center shrink-0 ring-2 ring-white/8">
          {profile.profile_photo_url ? (
            <Image src={profile.profile_photo_url} alt={profile.name} fill className="object-cover" unoptimized />
          ) : (
            <span className="text-xl font-bold text-[#8E8E98]">{initial}</span>
          )}
        </div>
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

function EventList({ events }: { events: EventWithStatus[] }) {
  return (
    <ul className="space-y-2">
      {events.map((event) => (
        <li
          key={event.id}
          className="rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 hover:border-white/12 transition-colors"
        >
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
            <a
              href={event.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-brand hover:text-[#2D6EC9] transition-colors mt-1.5 inline-block"
            >
              View event ↗
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}
