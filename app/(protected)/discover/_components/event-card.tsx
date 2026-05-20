import Image from 'next/image'
import Link from 'next/link'
import type { Event } from '@/types/database'
import EventInterestButton from './event-interest-button'

type Creator = { id: string; name: string; photoUrl: string | null }

type Props = {
  event: Event
  userInterest: 'going' | 'interested' | null
  creator?: Creator | null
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

function CreatorAvatar({ creator }: { creator: Creator }) {
  const inner = creator.photoUrl ? (
    <div className="relative w-6 h-6 overflow-hidden rounded-full ring-2 ring-white">
      <Image src={creator.photoUrl} alt={creator.name} fill className="object-cover" unoptimized />
    </div>
  ) : (
    <div className="w-6 h-6 rounded-full bg-amber-100 ring-2 ring-white flex items-center justify-center">
      <span className="text-[10px] font-semibold text-amber-700">{creator.name.charAt(0).toUpperCase()}</span>
    </div>
  )
  return (
    <Link href={`/friends/${creator.id}`} title={`Created by ${creator.name}`} className="shrink-0">
      {inner}
    </Link>
  )
}

export default function EventCard({ event, userInterest, creator }: Props) {
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden bg-white flex flex-col">
      {event.cover_image_url && (
        <div className="relative h-40 w-full bg-gray-100">
          <Image
            src={event.cover_image_url}
            alt={event.title}
            fill
            className="object-cover"
            unoptimized
          />
        </div>
      )}
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500 mb-1">{formatDate(event.date)}</p>
            <h2 className="text-sm font-semibold text-gray-900 line-clamp-2">{event.title}</h2>
            <p className="text-xs text-gray-500 mt-1">{event.venue_name}</p>
          </div>
          {creator && <CreatorAvatar creator={creator} />}
        </div>
        <div className="flex items-center justify-between mt-auto">
          {event.borough && (
            <span className="text-xs bg-gray-100 text-gray-600 rounded-full px-2 py-0.5">
              {event.borough}
            </span>
          )}
          {event.external_url && (
            <a
              href={event.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-gray-500 hover:text-gray-900 transition-colors"
            >
              Details ↗
            </a>
          )}
        </div>
        <EventInterestButton eventId={event.id} userInterest={userInterest} />
      </div>
    </div>
  )
}
