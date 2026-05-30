'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { setEventInterest, removeEventInterest } from '@/app/(protected)/discover/actions'
import type { FriendActivityEvent, OtherAttendee } from './friend-calendar'
import FriendPickerPopup from './friend-picker-popup'

type Props = {
  event: FriendActivityEvent
  allAttendees: FriendActivityEvent[]
  userInterest: 'going' | 'interested' | null
}

function FriendAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  return (
    <div className="relative h-6 w-6 rounded-full bg-white/10 flex items-center justify-center ring-2 ring-[#0c1623] overflow-hidden shrink-0">
      {photoUrl ? (
        <Image src={photoUrl} alt={name} fill className="object-cover" unoptimized />
      ) : (
        <span className="text-[9px] font-semibold text-[#8E8E98]">{name.charAt(0).toUpperCase()}</span>
      )}
    </div>
  )
}

function OtherAttendeeRow({ other }: { other: OtherAttendee }) {
  const [expanded, setExpanded] = useState(false)
  const count = other.commonEvents.length

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/friends/${other.id}`} className="text-xs font-medium text-[#D4D4DC] hover:text-brand transition-colors">
            {other.name}
          </Link>
          <span className="text-xs text-[#3A3A45]"> · via </span>
          <Link href={`/friends/${other.bridge.id}`} className="text-xs text-[#52525C] hover:text-[#8E8E98] transition-colors">
            {other.bridge.name}
          </Link>
        </div>
        {count > 0 ? (
          <button
            onClick={() => setExpanded(v => !v)}
            className="text-xs text-[#52525C] hover:text-[#8E8E98] transition-colors whitespace-nowrap shrink-0"
          >
            {count} in common {expanded ? '▴' : '▾'}
          </button>
        ) : (
          <span className="text-xs text-[#3A3A45] shrink-0">No events in common</span>
        )}
      </div>
      {expanded && (
        <ul className="mt-1.5 space-y-1 pl-2 border-l border-white/8">
          {other.commonEvents.map(e => (
            <li key={e.id} className="text-xs text-[#52525C]">
              {e.title}
              <span className="ml-1 text-[#2A2A35]">
                · {new Date(e.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AttendeeRow({
  attendees,
  otherAttendees = [],
}: {
  attendees: FriendActivityEvent[]
  otherAttendees?: OtherAttendee[]
}) {
  const [expanded, setExpanded] = useState(false)
  const othersCount = otherAttendees.length
  const total = attendees.length + othersCount
  if (total === 0) return null

  const parts: React.ReactNode[] = []

  attendees.forEach((a, i) => {
    const isLast = i === attendees.length - 1
    if (i > 0) {
      parts.push(isLast && othersCount === 0 ? (attendees.length === 2 ? ' and ' : ', and ') : ', ')
    }
    parts.push(
      <Link
        key={a.friend.id}
        href={`/friends/${a.friend.id}`}
        className="font-semibold text-[#E8E8F0] hover:text-brand transition-colors"
      >
        {a.friend.name.split(' ')[0]}
      </Link>
    )
  })

  if (othersCount > 0) {
    if (attendees.length > 0) {
      parts.push(attendees.length === 1 ? ' and ' : ', and ')
    }
    parts.push(
      <button
        key="others"
        onClick={() => setExpanded(v => !v)}
        className="font-medium text-[#6E6E7A] hover:text-[#A0A0AA] underline underline-offset-2 transition-colors"
      >
        {othersCount} {othersCount === 1 ? 'friend of a friend' : 'friends of friends'}
      </button>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex -space-x-1.5 shrink-0">
          {attendees.slice(0, 3).map(a => (
            <FriendAvatar key={a.friend.id} name={a.friend.name} photoUrl={a.friend.profilePhotoUrl} />
          ))}
        </div>
        <p className="text-sm text-[#9E9EAA]">{parts}</p>
      </div>
      {expanded && (
        <div className="rounded-lg bg-white/[0.04] px-3 py-2.5 space-y-3 border border-white/[0.06]">
          {otherAttendees.map(other => (
            <OtherAttendeeRow key={other.id} other={other} />
          ))}
        </div>
      )}
    </div>
  )
}

export default function NeighborhoodEventCard({ event, allAttendees, userInterest: initialInterest }: Props) {
  const [pending, startTransition] = useTransition()
  const [myInterest, setMyInterest] = useState<'going' | 'interested' | null>(initialInterest)

  const going      = allAttendees.filter(a => a.status === 'going')
  const interested = allAttendees.filter(a => a.status === 'interested')

  const otherGoing      = (allAttendees.find(a => a.otherGoingAttendees)?.otherGoingAttendees      ?? []).filter(o => o.bridge.isBridge)
  const otherInterested = (allAttendees.find(a => a.otherInterestedAttendees)?.otherInterestedAttendees ?? []).filter(o => o.bridge.isBridge)

  const hasGoing      = going.length > 0 || otherGoing.length > 0
  const hasInterested = interested.length > 0 || otherInterested.length > 0

  const dateStr = new Date(event.date).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
  })

  function handleInterest(status: 'going' | 'interested') {
    const next = myInterest === status ? null : status
    setMyInterest(next)
    startTransition(() => next ? setEventInterest(event.eventId, next) : removeEventInterest(event.eventId))
  }

  const accentClass = hasGoing
    ? 'from-green-500/70 via-green-500/20 to-transparent'
    : 'from-brand/70 via-brand/20 to-transparent'

  return (
    <div className="rounded-2xl bg-[#0c1623] border border-white/[0.08] shadow-xl shadow-black/40 overflow-hidden">
      {/* Map-legend accent line */}
      <div className={`h-[2px] w-full bg-gradient-to-r ${accentClass}`} />

      <div className="p-4 space-y-4">

        {/* Title + meta */}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            {event.externalUrl ? (
              <a
                href={event.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[15px] font-bold text-[#F0F0F8] hover:text-brand transition-colors leading-snug"
              >
                {event.title}
              </a>
            ) : (
              <p className="text-[15px] font-bold text-[#F0F0F8] leading-snug">{event.title}</p>
            )}
            {event.externalUrl && (
              <span className="text-brand text-xs shrink-0 mt-0.5 opacity-70">↗</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[11px] text-[#8E8E98] tracking-wide">{dateStr}</span>
            {event.venueName && (
              <>
                <span className="text-[#52525C]">·</span>
                <span className="text-[11px] text-[#7A7A8A]">◈ {event.venueName}</span>
              </>
            )}
          </div>

          {event.series && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-[#3A3A45] font-mono uppercase tracking-widest">Series</span>
              <Link
                href={`/series/${event.series.id}`}
                className="text-[11px] font-semibold text-brand hover:underline leading-none"
              >
                {event.series.name}
              </Link>
              <span className="text-[11px] text-[#3A3A45] leading-none">
                · {event.series.cadence ?? 'ad-hoc'}
              </span>
            </div>
          )}
        </div>

        {/* Attendees */}
        {(hasGoing || hasInterested) && (
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-3 space-y-3">
            {hasGoing && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 shrink-0" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-green-400">Going</span>
                </div>
                <AttendeeRow attendees={going} otherAttendees={otherGoing} />
              </div>
            )}
            {hasGoing && hasInterested && (
              <div className="border-t border-white/[0.05]" />
            )}
            {hasInterested && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand shrink-0" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-400">Interested</span>
                </div>
                <AttendeeRow attendees={interested} otherAttendees={otherInterested} />
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={() => handleInterest('interested')}
            disabled={pending}
            className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all disabled:opacity-40 ${
              myInterest === 'interested'
                ? 'bg-brand/20 text-brand border border-brand/40 shadow-inner shadow-brand/10'
                : 'border border-white/[0.08] text-[#8E8E98] hover:border-white/20 hover:text-[#C0C0CC] hover:bg-white/[0.04]'
            }`}
          >
            Interested
          </button>
          <button
            onClick={() => handleInterest('going')}
            disabled={pending}
            className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all disabled:opacity-40 ${
              myInterest === 'going'
                ? 'bg-green-600 text-white shadow-lg shadow-green-900/40'
                : 'border border-white/[0.08] text-[#8E8E98] hover:border-green-700/40 hover:text-green-400 hover:bg-green-950/30'
            }`}
          >
            Going
          </button>
          <FriendPickerPopup
            eventId={event.eventId}
            eventTitle={event.title}
            disabled={pending}
            buttonClassName="rounded-xl px-3 py-2.5 text-xs font-semibold border border-white/[0.08] text-[#8E8E98] hover:border-white/20 hover:text-[#C0C0CC] hover:bg-white/[0.04] transition-all disabled:opacity-40"
          />
        </div>

      </div>
    </div>
  )
}
