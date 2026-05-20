'use client'
import { useState } from 'react'
import Image from 'next/image'

type Person = { id: string; name: string; profilePhotoUrl: string | null }
type EventCreator = Person

export type FofActivityEvent = {
  eventId: string
  title: string
  date: string
  venueName: string
  borough: string | null
  externalUrl: string | null
  source: string
  status: 'going' | 'interested'
  fofUser: Person
  mutualFriends: Person[]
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
  entries: { fofUser: Person; mutualFriends: Person[]; status: 'going' | 'interested' }[]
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

function buildEventsByDate(events: FofActivityEvent[]): Map<string, CalendarEvent[]> {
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
        entries: [],
      })
    }
    const existing = byEventId.get(e.eventId)!
    const alreadyAdded = existing.entries.find(en => en.fofUser.id === e.fofUser.id)
    if (!alreadyAdded) {
      existing.entries.push({ fofUser: e.fofUser, mutualFriends: e.mutualFriends, status: e.status })
    }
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

export default function FofCalendar({ events }: { events: FofActivityEvent[] }) {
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
        No activity yet — once friends-of-friends mark events, they&apos;ll appear here.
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
            return <div key={`e${i}`} className="border-r border-b border-gray-100 bg-gray-50 min-h-[72px]" />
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
                  const hasGoing = event.entries.some(e => e.status === 'going')
                  const isSelected = selected?.eventId === event.eventId
                  return (
                    <button
                      key={event.eventId}
                      onClick={() => setSelected(isSelected ? null : event)}
                      className={`w-full text-left rounded px-1.5 py-1 leading-tight transition-colors ${
                        hasGoing
                          ? `bg-green-100 text-green-800 hover:bg-green-200 ${isSelected ? 'ring-1 ring-green-400' : ''}`
                          : `bg-purple-100 text-purple-800 hover:bg-purple-200 ${isSelected ? 'ring-1 ring-purple-400' : ''}`
                      }`}
                    >
                      <span className="line-clamp-2 block text-[11px] font-medium leading-snug">{event.title}</span>
                      <div className="flex items-center justify-between mt-0.5 gap-1">
                        <span className="text-[9px] opacity-60 shrink-0">{formatTime(event.date)}</span>
                        <div className="flex -space-x-1 shrink-0">
                          {event.entries.slice(0, 3).map(en => (
                            <Avatar key={en.fofUser.id} name={en.fofUser.name} photoUrl={en.fofUser.profilePhotoUrl} size={12} />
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

          <div className="space-y-3">
            {selected.entries.map(entry => (
              <div key={entry.fofUser.id} className="space-y-1">
                <div className="flex items-center gap-2">
                  <Avatar name={entry.fofUser.name} photoUrl={entry.fofUser.profilePhotoUrl} size={20} />
                  <span className="text-xs font-medium text-gray-800">{entry.fofUser.name}</span>
                  <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded-full ${
                    entry.status === 'going'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-purple-100 text-purple-700'
                  }`}>
                    {entry.status}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 pl-7">
                  <span className="text-[10px] text-gray-400">via</span>
                  {entry.mutualFriends.map(mf => (
                    <div key={mf.id} className="flex items-center gap-1">
                      <Avatar name={mf.name} photoUrl={mf.profilePhotoUrl} size={14} />
                      <span className="text-[10px] text-gray-500">{mf.name}</span>
                    </div>
                  ))}
                </div>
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
