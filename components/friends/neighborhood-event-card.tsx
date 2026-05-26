'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { setEventInterest, removeEventInterest } from '@/app/(protected)/discover/actions'
import type { FriendActivityEvent, OtherAttendee } from './friend-calendar'

type Props = {
  event: FriendActivityEvent
  allAttendees: FriendActivityEvent[]
  userInterest: 'going' | 'interested' | null
}

function OtherAttendeeRow({ other }: { other: OtherAttendee }) {
  const [expanded, setExpanded] = useState(false)
  const count = other.commonEvents.length

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#F2F2F5]">{other.name}</span>
        {count > 0 ? (
          <button
            onClick={() => setExpanded(v => !v)}
            className="text-xs text-[#8E8E98] hover:text-[#F2F2F5] transition-colors whitespace-nowrap"
          >
            {count} common historical {count === 1 ? 'event' : 'events'} {expanded ? '▴' : '▾'}
          </button>
        ) : (
          <span className="text-xs text-[#52525C]">No common events</span>
        )}
      </div>
      {expanded && (
        <ul className="mt-1.5 space-y-1 pl-2 border-l border-white/10">
          {other.commonEvents.map(e => (
            <li key={e.id} className="text-xs text-[#52525C]">
              {e.title}
              <span className="ml-1 text-[#3A3A45]">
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
        className="font-medium text-[#F2F2F5] hover:text-brand transition-colors"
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
        className="font-medium text-[#8E8E98] hover:text-[#F2F2F5] underline underline-offset-2 transition-colors"
      >
        {othersCount} {othersCount === 1 ? 'other' : 'others'}
      </button>
    )
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-[#8E8E98]">{parts}</p>
      {expanded && (
        <div className="rounded-lg bg-white/5 px-3 py-2.5 space-y-3">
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

  const otherGoing      = allAttendees.find(a => a.otherGoingAttendees)?.otherGoingAttendees      ?? []
  const otherInterested = allAttendees.find(a => a.otherInterestedAttendees)?.otherInterestedAttendees ?? []

  const dateStr = new Date(event.date).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
  })

  function handleInterest(status: 'going' | 'interested') {
    const next = myInterest === status ? null : status
    setMyInterest(next)
    startTransition(() => next ? setEventInterest(event.eventId, next) : removeEventInterest(event.eventId))
  }

  return (
    <div className="rounded-lg bg-white/5 p-3 space-y-3">
      <div>
        {event.externalUrl ? (
          <a
            href={event.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-[#F2F2F5] hover:text-brand transition-colors"
          >
            {event.title} ↗
          </a>
        ) : (
          <p className="text-sm font-semibold text-[#F2F2F5]">{event.title}</p>
        )}
        <p className="text-xs text-[#52525C] mt-0.5">
          {dateStr}{event.venueName ? ` · ${event.venueName}` : ''}
        </p>
        {event.series && (
          <div className="flex items-center gap-1 mt-1 flex-wrap">
            <Link
              href={`/series/${event.series.id}`}
              className="text-[11px] font-semibold text-brand hover:underline leading-none"
            >
              {event.series.name}
            </Link>
            <span className="text-[11px] text-[#52525C] leading-none">
              · Happens {event.series.cadence ?? 'ad-hoc'}
            </span>
          </div>
        )}
      </div>

      {(going.length > 0 || otherGoing.length > 0) && (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52525C]">Going</p>
          <AttendeeRow attendees={going} otherAttendees={otherGoing} />
        </div>
      )}

      {(interested.length > 0 || otherInterested.length > 0) && (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52525C]">Interested</p>
          <AttendeeRow attendees={interested} otherAttendees={otherInterested} />
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button
          onClick={() => handleInterest('interested')}
          disabled={pending}
          className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
            myInterest === 'interested'
              ? 'bg-brand/15 text-brand border border-brand/30'
              : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
          }`}
        >
          Interested
        </button>
        <button
          onClick={() => handleInterest('going')}
          disabled={pending}
          className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
            myInterest === 'going'
              ? 'bg-green-600 text-white border border-green-600'
              : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
          }`}
        >
          Going
        </button>
        <button
          onClick={() => {/* TODO: open friend picker */}}
          disabled={pending}
          className="rounded-xl px-3 py-2 text-xs font-semibold border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5] transition-all disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  )
}
