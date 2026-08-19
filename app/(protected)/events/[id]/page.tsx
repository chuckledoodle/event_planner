import { notFound, redirect } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getClosenessMap } from '@/lib/friend-graph'
import { eventVenueLabel } from '@/lib/event-location'
import { isTicketed } from '@/lib/sources'
import EventInterestButton from '@/app/(protected)/explore/_components/event-interest-button'
import MarkGoingChip from './_components/mark-going-chip'

type EventRow = {
  id: string
  title: string
  description: string
  date: string
  venue_name: string | null
  borough: string | null
  neighborhood: string | null
  street_address: string | null
  cover_image_url: string | null
  external_url: string | null
  source: string
  created_by: string | null
  admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null
  creator: { id: string; name: string; profile_photo_url: string | null } | null
  series: { id: string; name: string; cadence: string | null } | null
}

type AttendeeRow = {
  status: string
  user_id: string
  user: { id: string; name: string; profile_photo_url: string | null } | null
}

type Attendee = {
  id: string
  name: string
  photoUrl: string | null
  status: 'going' | 'interested'
  closeness: number
  isMe: boolean
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

function Avatar({ name, photoUrl, size }: { name: string; photoUrl: string | null; size: 'sm' | 'lg' }) {
  const dim = size === 'lg' ? 'h-14 w-14 text-lg' : 'h-8 w-8 text-xs'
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

function AttendeeList({ label, color, attendees }: { label: string; color: string; attendees: Attendee[] }) {
  if (attendees.length === 0) return null
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full inline-block`} style={{ backgroundColor: color }} />
        {label} ({attendees.length})
      </h2>
      <ul className="space-y-2">
        {attendees.map(a => {
          const href = a.isMe ? '/profile' : `/friends/${a.id}`
          const wrapperClass = a.isMe
            ? 'flex items-center gap-3 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2.5 hover:bg-brand/15 transition-colors'
            : 'flex items-center gap-3 rounded-xl border border-white/8 bg-[#0F1523] px-3 py-2.5 hover:border-white/12 transition-colors'
          return (
            <li key={a.id}>
              <Link href={href} className={wrapperClass}>
                <Avatar name={a.name} photoUrl={a.photoUrl} size="sm" />
                <span className="text-sm font-medium text-[#F2F2F5]">
                  {a.isMe ? 'You' : a.name}
                </span>
                {a.isMe && (
                  <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-brand">Me</span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: eventRaw } = await supabase
    .from('events')
    .select('id,title,description,date,venue_name,borough,neighborhood,street_address,cover_image_url,external_url,source,created_by,admission_type,creator:users!created_by(id,name,profile_photo_url),series(id,name,cadence)')
    .eq('id', id)
    .maybeSingle()

  if (!eventRaw) notFound()
  const event = eventRaw as unknown as EventRow

  const [{ data: attendeesRaw }, { data: myInterestRaw }] = await Promise.all([
    supabase
      .from('event_interests')
      .select('status, user_id, user:users(id,name,profile_photo_url)')
      .eq('event_id', id),
    supabase
      .from('event_interests')
      .select('status')
      .eq('event_id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
  ])

  const attendeeRows = ((attendeesRaw ?? []) as unknown as AttendeeRow[])
    .filter(r => r.user !== null)

  const closenessMap = await getClosenessMap(
    supabase,
    user.id,
    attendeeRows.map(r => r.user_id),
  )

  const attendees: Attendee[] = attendeeRows.map(r => ({
    id: r.user!.id,
    name: r.user!.name,
    photoUrl: r.user!.profile_photo_url,
    status: r.status as 'going' | 'interested',
    closeness: closenessMap.get(r.user_id) ?? 0,
    isMe: r.user_id === user.id,
  }))

  // "Me" always sorts to the top of its section; the rest by closeness desc, then name.
  const sortByCloseness = (a: Attendee, b: Attendee) => {
    if (a.isMe !== b.isMe) return a.isMe ? -1 : 1
    return b.closeness - a.closeness || a.name.localeCompare(b.name)
  }

  const going = attendees.filter(a => a.status === 'going').sort(sortByCloseness)
  const interested = attendees.filter(a => a.status === 'interested').sort(sortByCloseness)
  const myInterest = (myInterestRaw?.status ?? null) as 'going' | 'interested' | null

  const location = event.neighborhood
    ? `${event.neighborhood}${event.borough ? ` · ${event.borough}` : ''}`
    : event.borough

  return (
    <main className="mx-auto max-w-lg px-6 py-8 space-y-6">
      <Link href="/explore" className="inline-flex items-center gap-1.5 text-sm text-[#52525C] hover:text-brand transition-colors">
        ← Back
      </Link>

      {event.cover_image_url && (
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-white/5">
          <Image src={event.cover_image_url} alt={event.title} fill className="object-cover" unoptimized />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        </div>
      )}

      <header className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525C]">
          {formatDate(event.date)}
        </p>
        <h1 className="text-2xl font-bold text-[#F2F2F5] leading-tight">{event.title}</h1>
        <p className="text-sm text-[#8E8E98]">
          {eventVenueLabel(event)}{location ? ` · ${location}` : ''}
        </p>
        {event.series && (
          <Link
            href={`/series/${event.series.id}`}
            className="inline-flex items-center gap-1 mt-1 rounded-full bg-white/6 hover:bg-white/12 px-3 py-1 text-xs font-medium text-[#8E8E98] hover:text-[#F2F2F5] transition-colors"
          >
            {event.series.name}
            {event.series.cadence && <span className="text-[#52525C]"> · {event.series.cadence}</span>}
          </Link>
        )}
      </header>

      <EventInterestButton eventId={event.id} userInterest={myInterest} hideGoing={isTicketed(event.admission_type)} />

      {event.external_url && (
        isTicketed(event.admission_type) ? (
          <MarkGoingChip
            eventId={event.id}
            externalUrl={event.external_url}
            currentInterest={myInterest}
          />
        ) : (
          <a
            href={event.external_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2.5 text-sm font-semibold text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5] transition-colors"
          >
            View on source site
            <span aria-hidden="true">↗</span>
          </a>
        )
      )}

      {event.description && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider">About</h2>
          <p className="text-sm text-[#F2F2F5] leading-relaxed whitespace-pre-wrap">{event.description}</p>
        </section>
      )}

      {event.creator && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider">Hosted by</h2>
          <Link
            href={`/friends/${event.creator.id}`}
            className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#0F1523] px-3 py-2.5 hover:border-white/12 transition-colors w-fit"
          >
            <Avatar name={event.creator.name} photoUrl={event.creator.profile_photo_url} size="sm" />
            <span className="text-sm font-medium text-[#F2F2F5]">{event.creator.name}</span>
          </Link>
        </section>
      )}

      {going.length === 0 && interested.length === 0 ? (
        <p className="text-sm text-[#52525C] text-center py-6">No RSVPs yet.</p>
      ) : (
        <div className="space-y-6">
          <AttendeeList label="Going" color="#22c55e" attendees={going} />
          <AttendeeList label="Interested" color="#3b82f6" attendees={interested} />
        </div>
      )}
    </main>
  )
}
