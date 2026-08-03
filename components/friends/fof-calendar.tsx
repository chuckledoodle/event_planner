'use client'
import { useState } from 'react'
import Image from 'next/image'
import { toLocalKey, formatTime } from '@/lib/calendar-utils'

type Person = { id: string; name: string; profilePhotoUrl: string | null }
type EventCreator = Person

export type FofActivityEvent = {
  eventId: string
  title: string
  date: string
  venueName: string | null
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
  venueName: string | null
  borough: string | null
  externalUrl: string | null
  source: string
  creator: EventCreator | null
  entries: { fofUser: Person; mutualFriends: Person[]; status: 'going' | 'interested' }[]
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function buildEventsByDate(events: FofActivityEvent[]): Map<string, CalendarEvent[]> {
  const byEventId = new Map<string, CalendarEvent>()
  for (const e of events) {
    if (!byEventId.has(e.eventId)) {
      byEventId.set(e.eventId, {
        eventId: e.eventId, title: e.title, date: e.date, venueName: e.venueName,
        borough: e.borough, externalUrl: e.externalUrl, source: e.source, creator: e.creator, entries: [],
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
      className="rounded-full bg-white/10 flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      <span className="font-semibold text-[#8E8E98]">{name.charAt(0).toUpperCase()}</span>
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
      <p className="text-sm text-[#52525C] text-center py-12">
        No activity yet — once friends-of-friends mark events, they&apos;ll appear here.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          onClick={prevMonth}
          className="p-1.5 rounded-lg hover:bg-white/8 text-[#52525C] hover:text-[#F2F2F5] text-lg leading-none transition-colors"
        >
          ‹
        </button>
        <span className="text-sm font-semibold text-[#F2F2F5]">{MONTHS[month]} {year}</span>
        <button
          onClick={nextMonth}
          className="p-1.5 rounded-lg hover:bg-white/8 text-[#52525C] hover:text-[#F2F2F5] text-lg leading-none transition-colors"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7">
        {DAYS.map(d => (
          <div key={d} className="text-center text-[11px] font-medium text-[#52525C] pb-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 border-l border-t border-white/6 rounded-xl overflow-hidden">
        {cells.map((day, i) => {
          if (day === null) {
            return <div key={`e${i}`} className="border-r border-b border-white/6 bg-white/[0.01] min-h-[72px]" />
          }

          const key = dateKey(day)
          const dayEvents = eventsByDate.get(key) ?? []
          const todayStyle = isToday(day)

          return (
            <div key={day} className="border-r border-b border-white/6 p-1 min-h-[96px] min-w-0 overflow-hidden">
              <span className={`text-[11px] block mb-1 w-5 h-5 flex items-center justify-center rounded-full ${
                todayStyle
                  ? 'font-bold bg-brand text-white text-center leading-none'
                  : 'text-[#8E8E98]'
              }`}>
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
                      className={`w-full text-left rounded-md px-1.5 py-1 leading-tight transition-colors ${
                        hasGoing
                          ? `bg-green-600/80 text-white hover:bg-green-600/90 ${isSelected ? 'ring-1 ring-green-500/40' : ''}`
                          : `bg-brand/10 text-brand hover:bg-brand/15 ${isSelected ? 'ring-1 ring-brand/30' : ''}`
                      }`}
                    >
                      <span className="line-clamp-2 block text-[10px] font-medium leading-snug">{event.title}</span>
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
                  <p className="text-[10px] text-[#52525C] px-0.5">+{dayEvents.length - 2} more</p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {selected && (
        <div className="rounded-xl border border-white/10 bg-[#162030] p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F2F2F5]">{selected.title}</h3>
            <p className="text-xs text-[#8E8E98] mt-0.5">
              {new Date(selected.date).toLocaleDateString('en-US', {
                weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
              })}
            </p>
            <p className="text-xs text-[#52525C]">
              {selected.venueName || selected.borough || 'Location TBA'}{selected.venueName && selected.borough ? ` · ${selected.borough}` : ''}
            </p>
          </div>

          <div className="space-y-3">
            {selected.entries.map(entry => (
              <div key={entry.fofUser.id} className="space-y-1">
                <div className="flex items-center gap-2">
                  <Avatar name={entry.fofUser.name} photoUrl={entry.fofUser.profilePhotoUrl} size={20} />
                  <span className="text-xs font-medium text-[#F2F2F5]">{entry.fofUser.name}</span>
                  <span className={`ml-auto text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    entry.status === 'going'
                      ? 'bg-green-600/20 text-green-300'
                      : 'bg-brand/10 text-brand'
                  }`}>
                    {entry.status}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 pl-7">
                  <span className="text-[10px] text-[#52525C]">via</span>
                  {entry.mutualFriends.map(mf => (
                    <div key={mf.id} className="flex items-center gap-1">
                      <Avatar name={mf.name} photoUrl={mf.profilePhotoUrl} size={14} />
                      <span className="text-[10px] text-[#8E8E98]">{mf.name}</span>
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
              className="text-xs text-brand hover:text-[#2D6EC9] transition-colors inline-flex items-center gap-1"
            >
              View event ↗
            </a>
          )}
        </div>
      )}
    </div>
  )
}
