import Image from 'next/image'
import Link from 'next/link'
import type { Event } from '@/types/database'
import EventInterestButton from './event-interest-button'
import SendButton from './send-button'
import { classifyEvent, getCategoryMeta } from '@/lib/event-categories'
import { eventVenueLabel } from '@/lib/event-location'
import { isTicketed } from '@/lib/sources'

type Creator = { id: string; name: string; photoUrl: string | null }
export type FriendAttendee = { id: string; name: string; photoUrl: string | null; status: 'going' | 'interested' }
type SeriesSummary = { id: string; name: string; cadence: string | null }

type Props = {
  event: Event
  userInterest: 'going' | 'interested' | null
  creator?: Creator | null
  friendActivity?: FriendAttendee[]
  series?: SeriesSummary | null
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  })
}

function MiniAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  if (photoUrl) {
    return (
      <div className="relative w-5 h-5 overflow-hidden rounded-full ring-2 ring-[#0F1523] shrink-0">
        <Image src={photoUrl} alt={name} fill className="object-cover" unoptimized />
      </div>
    )
  }
  return (
    <div className="w-5 h-5 rounded-full bg-brand/20 ring-2 ring-[#0F1523] flex items-center justify-center shrink-0">
      <span className="text-[8px] font-bold text-brand">{name.charAt(0).toUpperCase()}</span>
    </div>
  )
}

function CreatorAvatar({ creator }: { creator: Creator }) {
  const inner = creator.photoUrl ? (
    <div className="relative w-5 h-5 overflow-hidden rounded-full ring-2 ring-[#0F1523]">
      <Image src={creator.photoUrl} alt={creator.name} fill className="object-cover" unoptimized />
    </div>
  ) : (
    <div className="w-5 h-5 rounded-full bg-white/10 ring-2 ring-[#0F1523] flex items-center justify-center">
      <span className="text-[8px] font-bold text-[#8E8E98]">{creator.name.charAt(0).toUpperCase()}</span>
    </div>
  )
  return (
    <Link href={`/friends/${creator.id}`} title={`Created by ${creator.name}`} className="shrink-0">
      {inner}
    </Link>
  )
}

export default function EventCard({ event, userInterest, creator, friendActivity = [], series }: Props) {
  const goingCount = friendActivity.filter(f => f.status === 'going').length
  const friendLabel = friendActivity.length === 1
    ? `${friendActivity[0].name.split(' ')[0]} is ${friendActivity[0].status}`
    : goingCount > 0
      ? `${goingCount} friend${goingCount > 1 ? 's' : ''} going`
      : `${friendActivity.length} friend${friendActivity.length > 1 ? 's' : ''} interested`

  const category = event.category ?? classifyEvent({ title: event.title, venueName: event.venue_name, source: event.source })
  const categoryMeta = getCategoryMeta(category)
  const CategoryIcon = categoryMeta.icon

  return (
    <div className="group rounded-2xl border border-white/8 overflow-hidden bg-[#0F1523] flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/40 hover:border-white/12">
      {event.cover_image_url ? (
        <div className="relative h-40 w-full bg-white/5 shrink-0">
          <Image
            src={event.cover_image_url}
            alt={event.title}
            fill
            className="object-cover"
            unoptimized
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        </div>
      ) : (
        <div
          className="relative h-40 w-full shrink-0 flex items-center justify-center overflow-hidden"
          style={{ background: `linear-gradient(135deg, ${categoryMeta.color}CC 0%, ${categoryMeta.color}55 60%, #0F1523 100%)` }}
          aria-label={`${categoryMeta.label} event`}
        >
          <CategoryIcon size={44} strokeWidth={1.5} className="text-white/85 drop-shadow" />
          <span className="absolute bottom-2 left-3 text-[10px] font-semibold text-white/85 uppercase tracking-wider">
            {categoryMeta.label}
          </span>
        </div>
      )}
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-[#52525C] mb-1 uppercase tracking-wide">
              {formatDate(event.date)}
            </p>
            <Link
              href={`/events/${event.id}`}
              className="text-[15px] font-semibold text-[#F2F2F5] line-clamp-2 leading-snug hover:underline block"
            >
              {event.title}
            </Link>
            <p className="text-xs text-[#8E8E98] mt-1">
              {event.neighborhood && event.venue_name ? `${event.neighborhood} · ${event.venue_name}` : eventVenueLabel(event)}
            </p>
            {series && (
              <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                <Link
                  href={`/series/${series.id}`}
                  className="text-[11px] font-semibold text-brand hover:underline leading-none"
                >
                  {series.name}
                </Link>
                <span className="text-[11px] text-[#52525C] leading-none">
                  · Happens {series.cadence ?? 'ad-hoc'}
                </span>
              </div>
            )}
          </div>
          {creator && <CreatorAvatar creator={creator} />}
        </div>

        {friendActivity.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="flex -space-x-1.5">
              {friendActivity.slice(0, 3).map((f) => (
                <MiniAvatar key={f.id} name={f.name} photoUrl={f.photoUrl} />
              ))}
            </div>
            <span className="text-xs font-medium text-green-400">
              {friendLabel}
            </span>
          </div>
        )}

        <div className="mt-auto">
          <EventInterestButton eventId={event.id} userInterest={userInterest} hideGoing={isTicketed(event.admission_type)} extra={<SendButton eventId={event.id} eventTitle={event.title} />} />
        </div>
      </div>
    </div>
  )
}
