'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { toLocalKey, formatTime } from '@/lib/calendar-utils'
import { setEventInterest, removeEventInterest } from '@/app/(protected)/explore/actions'
import FriendPickerPopup from './friend-picker-popup'

export type MyPlanEvent = {
  eventId: string
  title: string
  date: string
  venueName: string | null
  borough: string | null
  externalUrl: string | null
  source: string
  admissionType: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null
  status: 'going' | 'interested'
}

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
const DAYS   = ['Su','Mo','Tu','We','Th','Fr','Sa']

function buildByDate(events: MyPlanEvent[]) {
  const map = new Map<string, MyPlanEvent[]>()
  for (const e of events) {
    const key = toLocalKey(e.date)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(e)
  }
  return map
}

function EventDetail({ event, onClose }: { event: MyPlanEvent; onClose: () => void }) {
  const [pending, startTransition] = useTransition()
  const isPast = new Date(event.date) < new Date()

  function handleStatus(status: 'going' | 'interested') {
    startTransition(() => setEventInterest(event.eventId, status))
  }

  function handleRemove() {
    startTransition(async () => {
      await removeEventInterest(event.eventId)
      onClose()
    })
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#162030] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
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
          <p className="text-xs text-[#8E8E98] mt-0.5">
            {new Date(event.date).toLocaleDateString('en-US', {
              weekday: 'short', month: 'short', day: 'numeric',
              hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
            })}
          </p>
          <p className="text-xs text-[#52525C]">
            {event.venueName || event.borough || 'Location TBA'}{event.venueName && event.borough ? ` · ${event.borough}` : ''}
          </p>
        </div>
        <span className={`shrink-0 text-[10px] font-semibold px-2 py-1 rounded-full ${
          event.status === 'going'
            ? 'bg-green-600/20 text-green-300'
            : 'bg-brand/10 text-brand'
        }`}>
          {event.status === 'going' && isPast ? '✓ Went' : event.status}
        </span>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => handleStatus('interested')}
          disabled={pending}
          className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
            event.status === 'interested'
              ? 'bg-brand/15 text-brand border border-brand/30'
              : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
          }`}
        >
          Interested
        </button>
        <button
          onClick={() => handleStatus('going')}
          disabled={pending}
          className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
            event.status === 'going'
              ? 'bg-green-600 text-white border border-green-600'
              : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
          }`}
        >
          {event.status === 'going' && isPast ? '✓ Went' : 'Going'}
        </button>
        <FriendPickerPopup
          eventId={event.eventId}
          eventTitle={event.title}
          disabled={pending || new Date(event.date) < new Date()}
          buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        />
        <button
          onClick={handleRemove}
          disabled={pending}
          className="rounded-xl px-3 py-2 text-xs font-semibold border border-white/10 text-[#52525C] hover:border-red-500/30 hover:text-red-400 transition-all disabled:opacity-40"
        >
          Remove
        </button>
      </div>
    </div>
  )
}

export default function MyPlansCalendar({ events }: { events: MyPlanEvent[] }) {
  const today = new Date()
  const [year, setYear]     = useState(today.getFullYear())
  const [month, setMonth]   = useState(today.getMonth())
  const [selected, setSelected] = useState<MyPlanEvent | null>(null)

  const byDate   = buildByDate(events)
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  function prevMonth() {
    if (month === 0) { setYear(y => y - 1); setMonth(11) } else setMonth(m => m - 1)
    setSelected(null)
  }
  function nextMonth() {
    if (month === 11) { setYear(y => y + 1); setMonth(0) } else setMonth(m => m + 1)
    setSelected(null)
  }

  const dateKey  = (d: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const isToday  = (d: number) => d === today.getDate() && month === today.getMonth() && year === today.getFullYear()

  const cells: (number | null)[] = [
    ...Array<null>(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  if (events.length === 0) {
    return (
      <div className="text-center py-16 space-y-2">
        <p className="text-sm font-medium text-[#F2F2F5]">No plans yet</p>
        <p className="text-xs text-[#52525C]">
          Mark events as Going or Interested on the{' '}
          <Link href="/explore" className="text-brand hover:text-[#2D6EC9] transition-colors">
            Discover page
          </Link>{' '}
          and they&apos;ll appear here.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-white/8 text-[#52525C] hover:text-[#F2F2F5] text-lg leading-none transition-colors">‹</button>
        <span className="text-sm font-semibold text-[#F2F2F5]">{MONTHS[month]} {year}</span>
        <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-white/8 text-[#52525C] hover:text-[#F2F2F5] text-lg leading-none transition-colors">›</button>
      </div>

      <div className="grid grid-cols-7">
        {DAYS.map(d => (
          <div key={d} className="text-center text-[11px] font-medium text-[#52525C] pb-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 border-l border-t border-white/6 rounded-xl overflow-hidden">
        {cells.map((day, i) => {
          if (day === null) {
            return <div key={`e${i}`} className="border-r border-b border-white/6 bg-white/[0.01] min-h-[72px] min-w-0" />
          }

          const key = dateKey(day)
          const dayEvents = byDate.get(key) ?? []

          return (
            <div key={day} className="border-r border-b border-white/6 p-1 min-h-[96px] min-w-0 overflow-hidden">
              <span className={`text-[11px] block mb-1 w-5 h-5 flex items-center justify-center rounded-full ${
                isToday(day)
                  ? 'font-bold bg-brand text-white text-center leading-none'
                  : 'text-[#8E8E98]'
              }`}>
                {day}
              </span>
              <div className="space-y-1">
                {dayEvents.slice(0, 2).map(event => {
                  const isSelected = selected?.eventId === event.eventId
                  return (
                    <button
                      key={event.eventId}
                      onClick={() => setSelected(isSelected ? null : event)}
                      className={`w-full text-left rounded-md px-1.5 py-1 leading-tight transition-colors ${
                        event.status === 'going'
                          ? `bg-green-600/80 text-white hover:bg-green-600/90 ${isSelected ? 'ring-1 ring-green-500/40' : ''}`
                          : `bg-brand/10 text-brand hover:bg-brand/15 ${isSelected ? 'ring-1 ring-brand/30' : ''}`
                      }`}
                    >
                      <span className="line-clamp-2 block text-[10px] font-medium leading-snug">{event.title}</span>
                      <span className="text-[9px] opacity-60">{formatTime(event.date)}</span>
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
        <EventDetail event={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
