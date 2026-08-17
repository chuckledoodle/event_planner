import Image from 'next/image'
import Link from 'next/link'
import type { Event } from '@/types/database'
import EventInterestButton from './event-interest-button'
import { classifyEvent, getCategoryMeta } from '@/lib/event-categories'
import { eventVenueLabel } from '@/lib/event-location'
import { isTicketed } from '@/lib/sources'
import type { FriendAttendee } from './event-card'

type Creator = { id: string; name: string; photoUrl: string | null }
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
      <div className="relative w-4 h-4 overflow-hidden rounded-full ring-2 ring-[#0F1523] shrink-0">
        <Image src={photoUrl} alt={name} fill className="object-cover" unoptimized />
      </div>
    )
  }
  return (
    <div className="w-4 h-4 rounded-full bg-brand/20 ring-2 ring-[#0F1523] flex items-center justify-center shrink-0">
      <span className="text-[7px] font-bold text-brand">{name.charAt(0).toUpperCase()}</span>
    </div>
  )
}

export default function EventCardMobile({ event, userInterest, creator, friendActivity = [], series }: Props) {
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
    <div className="relative rounded-2xl border border-white/8 bg-[#0F1523] p-3 flex gap-3 active:bg-white/[0.03] transition-colors">
      <Link
        href={`/events/${event.id}`}
        aria-label={event.title}
        className="absolute inset-0 rounded-2xl"
      />
      {event.cover_image_url ? (
        <div className="relative w-20 h-20 shrink-0 rounded-xl overflow-hidden bg-white/5">
          <Image
            src={event.cover_image_url}
            alt=""
            fill
            className="object-cover"
            unoptimized
          />
        </div>
      ) : (
        <div
          className="relative w-20 h-20 shrink-0 rounded-xl overflow-hidden flex items-center justify-center"
          style={{ background: `linear-gradient(135deg, ${categoryMeta.color}CC 0%, ${categoryMeta.color}55 60%, #0F1523 100%)` }}
          aria-label={`${categoryMeta.label} event`}
        >
          <CategoryIcon size={28} strokeWidth={1.5} className="text-white/85 drop-shadow" />
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <p className="text-[10px] font-medium text-[#52525C] uppercase tracking-wide">
          {formatDate(event.date)}
        </p>
        <h3 className="text-[14px] font-semibold text-[#F2F2F5] line-clamp-2 leading-snug">
          {event.title}
        </h3>
        <p className="text-[11px] text-[#8E8E98] truncate">
          {event.neighborhood && event.venue_name ? `${event.neighborhood} · ${event.venue_name}` : eventVenueLabel(event)}
        </p>
        {series && (
          <Link
            href={`/series/${series.id}`}
            className="relative z-10 text-[10px] font-semibold text-brand hover:underline leading-none truncate w-fit"
          >
            {series.name} · {series.cadence ?? 'ad-hoc'}
          </Link>
        )}
        {friendActivity.length > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="flex -space-x-1">
              {friendActivity.slice(0, 3).map((f) => (
                <MiniAvatar key={f.id} name={f.name} photoUrl={f.photoUrl} />
              ))}
            </div>
            <span className="text-[11px] font-medium text-green-400 truncate">
              {friendLabel}
            </span>
          </div>
        )}
        {creator && (
          <p className="text-[10px] text-[#52525C] truncate">by {creator.name}</p>
        )}
      </div>
      <div className="relative z-10 shrink-0">
        <EventInterestButton eventId={event.id} userInterest={userInterest} hideGoing={isTicketed(event.admission_type)} variant="icons" />
      </div>
    </div>
  )
}
