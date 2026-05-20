'use client'
import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'

type EventCreator = { id: string; name: string; profilePhotoUrl: string | null }

export type FriendActivityEvent = {
  eventId: string
  title: string
  date: string
  venueName: string
  borough: string | null
  externalUrl: string | null
  source: string
  status: 'going' | 'interested'
  friend: { id: string; name: string; profilePhotoUrl: string | null }
  creator: EventCreator | null
}

type CalendarEvent = {
  eventId: string
  title: string
  date: string
  venueName: string
  borough: string | null
  externalUrl: string | null
  source: string
  creator: EventCreator | null
  friends: { id: string; name: string; profilePhotoUrl: string | null; status: 'going' | 'interested' }[]
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function formatTime(dateStr: string) {
  const d = new Date(dateStr)
  const h = d.getHours()
  const m = d.getMinutes()
  const ampm = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 || 12
  return m === 0 ? `${h12}${ampm}` : `${h12}:${String(m).padStart(2, '0')}${ampm}`
}

function toLocalKey(dateStr: string) {
  const d = new Date(dateStr)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function buildEventsByDate(events: FriendActivityEvent[]): Map<string, CalendarEvent[]> {
  const byEventId = new Map<string, CalendarEvent>()
  for (const e of events) {
    if (!byEventId.has(e.eventId)) {
      byEventId.set(e.eventId, {
        eventId: e.eventId,
        title: e.title,
        date: e.date,
        venueName: e.venueName,
        borough: e.borough,
        externalUrl: e.externalUrl,
        source: e.source,
        creator: e.creator,
        friends: [],
      })
    }
    byEventId.get(e.eventId)!.friends.push({ ...e.friend, status: e.status })
  }

  const byDate = new Map<string, CalendarEvent[]>()
  for (const event of byEventId.values()) {
    const key = toLocalKey(event.date)
    if (!byDate.has(key)) byDate.set(key, [])
    byDate.get(key)!.push(event)
  }
  return byDate
}

function Avatar({ name, photoUrl, size = 20 }: { name: string; photoUrl: string | null; size?: number }) {
  if (photoUrl) {
    return (
      <div className="relative overflow-hidden rounded-full shrink-0" style={{ width: size, height: size }}>
        <Image src={photoUrl} alt={name} fill className="object-cover" unoptimized />
      </div>
    )
  }
  return (
    <div
      className="rounded-full bg-gray-300 flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      <span className="font-medium text-gray-600">{name.charAt(0).toUpperCase()}</span>
    </div>
  )
}

function CreatorChip({ creator }: { creator: EventCreator }) {
  return creator.profilePhotoUrl ? (
    <div className="relative w-3 h-3 overflow-hidden rounded-full shrink-0 ring-1 ring-amber-300">
      <Image src={creator.profilePhotoUrl} alt={creator.name} fill className="object-cover" unoptimized />
    </div>
  ) : (
    <div className="w-3 h-3 rounded-full bg-amber-100 ring-1 ring-amber-300 flex items-center justify-center shrink-0">
      <span style={{ fontSize: 7 }} className="font-semibold text-amber-700">{creator.name.charAt(0).toUpperCase()}</span>
    </div>
  )
}

export default function FriendCalendar({ events }: { events: FriendActivityEvent[] }) {
  const today = new Date()
  const [year, setYear] = useState(today.getFullYear())
  const [month, setMonth] = useState(today.getMonth())
  const [selected, setSelected] = useState<CalendarEvent | null>(null)

  const eventsByDate = buildEventsByDate(events)

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  function prevMonth() {
    if (month === 0) { setYear(y => y - 1); setMonth(11) }
    else setMonth(m => m - 1)
    setSelected(null)
  }

  function nextMonth() {
    if (month === 11) { setYear(y => y + 1); setMonth(0) }
    else setMonth(m => m + 1)
    setSelected(null)
  }

  const dateKey = (d: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

  const isToday = (d: number) =>
    d === today.getDate() && month === today.getMonth() && year === today.getFullYear()

  const cells: (number | null)[] = [
    ...Array<null>(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  if (events.length === 0) {
    return (
      <p className="text-sm text-gray-500 text-center py-12">
        No activity yet — once friends mark events, they&apos;ll appear here.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={prevMonth} className="p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-900 text-lg leading-none">
          ‹
        </button>
        <span className="text-sm font-medium text-gray-900">{MONTHS[month]} {year}</span>
        <button onClick={nextMonth} className="p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-900 text-lg leading-none">
          ›
        </button>
      </div>

      <div className="grid grid-cols-7">
        {DAYS.map(d => (
          <div key={d} className="text-center text-[11px] text-gray-400 pb-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 border-l border-t border-gray-100 rounded overflow-hidden">
        {cells.map((day, i) => {
          if (day === null) {
            return <div key={`e${i}`} className="border-r border-b border-gray-100 bg-gray-50 min-h-[72px] min-w-0" />
          }

          const key = dateKey(day)
          const dayEvents = eventsByDate.get(key) ?? []

          return (
            <div key={day} className="border-r border-b border-gray-100 p-1 min-h-[96px] min-w-0 overflow-hidden">
              <span className={`text-[11px] block mb-1 ${isToday(day) ? 'font-bold text-blue-600' : 'text-gray-700'}`}>
                {day}
              </span>
              <div className="space-y-1">
                {dayEvents.slice(0, 2).map(event => {
                  const hasGoing = event.friends.some(f => f.status === 'going')
                  const isSelected = selected?.eventId === event.eventId
                  return (
                    <button
                      key={event.eventId}
                      onClick={() => setSelected(isSelected ? null : event)}
                      className={`w-full text-left rounded px-1.5 py-1 leading-tight transition-colors ${
                        hasGoing
                          ? `bg-green-100 text-green-800 hover:bg-green-200 ${isSelected ? 'ring-1 ring-green-400' : ''}`
                          : `bg-indigo-100 text-indigo-800 hover:bg-indigo-200 ${isSelected ? 'ring-1 ring-indigo-400' : ''}`
                      }`}
                    >
                      <span className="line-clamp-2 block text-[11px] font-medium leading-snug">{event.title}</span>
                      <div className="flex items-center justify-between mt-0.5 gap-1">
                        <span className="text-[9px] opacity-60 shrink-0">{formatTime(event.date)}</span>
                        <div className="flex -space-x-1 shrink-0">
                          {event.friends.slice(0, 3).map(f => (
                            <Avatar key={f.id} name={f.name} photoUrl={f.profilePhotoUrl} size={12} />
                          ))}
                        </div>
                      </div>
                    </button>
                  )
                })}
                {dayEvents.length > 2 && (
                  <p className="text-[10px] text-gray-400 px-0.5">+{dayEvents.length - 2} more</p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {selected && (
        <div className="rounded-lg border border-gray-200 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-gray-900">{selected.title}</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {new Date(selected.date).toLocaleDateString('en-US', {
                  weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
                })}
              </p>
              <p className="text-xs text-gray-500">
                {selected.venueName}{selected.borough ? ` · ${selected.borough}` : ''}
              </p>
            </div>
            {selected.source === 'user_created' && selected.creator && (
              <Link
                href={`/friends/${selected.creator.id}`}
                className="flex items-center gap-1.5 shrink-0 group"
                title={`Created by ${selected.creator.name}`}
              >
                <Avatar name={selected.creator.name} photoUrl={selected.creator.profilePhotoUrl} size={24} />
                <span className="text-[11px] text-gray-500 group-hover:text-gray-900 transition-colors">
                  {selected.creator.name}
                </span>
              </Link>
            )}
          </div>

          <div className="space-y-1.5">
            {selected.friends.map(f => (
              <div key={f.id} className="flex items-center gap-2">
                <Avatar name={f.name} photoUrl={f.profilePhotoUrl} size={20} />
                <span className="text-xs text-gray-700">{f.name}</span>
                <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded-full ${
                  f.status === 'going'
                    ? 'bg-green-100 text-green-700'
                    : 'bg-indigo-100 text-indigo-700'
                }`}>
                  {f.status}
                </span>
              </div>
            ))}
          </div>

          {selected.externalUrl && (
            <a
              href={selected.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-gray-900 underline hover:text-gray-600"
            >
              View event →
            </a>
          )}
        </div>
      )}
    </div>
  )
}
