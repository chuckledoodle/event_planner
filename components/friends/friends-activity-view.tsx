'use client'
import { useState, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import TimeSlider from './time-slider'
import FriendCalendar from './friend-calendar'
import type { FriendActivityEvent } from './friend-calendar'
import type { NeighborhoodActivity } from './neighborhood-map'
import { NEIGHBORHOOD_CENTROIDS } from '@/lib/neighborhood-centroids'

const NeighborhoodMap = dynamic(() => import('./neighborhood-map'), { ssr: false })

const TOTAL_WEEKS = 9

function getWeekBounds(weekIndex: number): { start: Date; end: Date } {
  const now = new Date()
  const startOfThisWeek = new Date(now)
  startOfThisWeek.setDate(now.getDate() - now.getDay())
  startOfThisWeek.setHours(0, 0, 0, 0)
  const start = new Date(startOfThisWeek)
  start.setDate(startOfThisWeek.getDate() + weekIndex * 7)
  const end = new Date(start)
  end.setDate(start.getDate() + 7)
  return { start, end }
}

function NeighborhoodDetail({
  neighborhood,
  events,
}: {
  neighborhood: string
  events: FriendActivityEvent[]
}) {
  const seen = new Set<string>()
  const uniqueEvents = events.filter(e => {
    if (seen.has(e.eventId)) return false
    seen.add(e.eventId)
    return true
  })

  return (
    <div className="rounded-xl border border-white/10 bg-[#1C1C21] p-4 space-y-3">
      <h3 className="text-sm font-semibold text-[#F2F2F5]">{neighborhood}</h3>
      <div className="space-y-2">
        {uniqueEvents.map(e => {
          const friends = events.filter(ev => ev.eventId === e.eventId)
          return (
            <div key={e.eventId} className="rounded-lg bg-white/5 p-3 space-y-1">
              <p className="text-sm font-medium text-[#F2F2F5]">{e.title}</p>
              <p className="text-xs text-[#8E8E98]">
                {new Date(e.date).toLocaleDateString('en-US', {
                  weekday: 'short', month: 'short', day: 'numeric',
                  hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
                })}
                {e.venueName ? ` · ${e.venueName}` : ''}
              </p>
              <p className="text-xs text-[#52525C]">
                {friends.map(f => `${f.friend.name.split(' ')[0]} is ${f.status}`).join(' · ')}
              </p>
              {e.externalUrl && (
                <a
                  href={e.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-brand hover:text-[#E84E20] transition-colors"
                >
                  Details ↗
                </a>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

type Props = {
  events: FriendActivityEvent[]
  hasFriends: boolean
}

export default function FriendsActivityView({ events, hasFriends }: Props) {
  const [view, setView] = useState<'map' | 'calendar'>('map')
  const [selectedWeek, setSelectedWeek] = useState(0)
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string | null>(null)

  const { start, end } = useMemo(() => getWeekBounds(selectedWeek), [selectedWeek])

  const weekEvents = useMemo(
    () => events.filter(e => { const d = new Date(e.date); return d >= start && d < end }),
    [events, start, end],
  )

  const neighborhoodActivities = useMemo((): NeighborhoodActivity[] => {
    const map = new Map<string, NeighborhoodActivity>()
    for (const e of weekEvents) {
      if (!e.neighborhood || !NEIGHBORHOOD_CENTROIDS[e.neighborhood]) continue
      if (!map.has(e.neighborhood)) map.set(e.neighborhood, { name: e.neighborhood, going: [], interested: [] })
      const bucket = map.get(e.neighborhood)!
      if (e.status === 'going') bucket.going.push(e)
      else bucket.interested.push(e)
    }
    return Array.from(map.values())
  }, [weekEvents])

  const selectedEvents = useMemo(
    () => selectedNeighborhood ? weekEvents.filter(e => e.neighborhood === selectedNeighborhood) : [],
    [weekEvents, selectedNeighborhood],
  )

  if (!hasFriends) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-2xl">👥</p>
        <p className="text-sm font-medium text-[#F2F2F5]">Add friends to see where your crew is going</p>
        <p className="text-xs text-[#52525C]">Their event activity will appear here on the map.</p>
        <Link
          href="/friends?tab=friends"
          className="inline-block mt-2 rounded-xl bg-brand hover:bg-[#E84E20] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Add friends
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#52525C] uppercase tracking-wider">Activity</span>
        <div className="flex rounded-lg border border-white/10 p-0.5 gap-0.5">
          {(['map', 'calendar'] as const).map(v => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors capitalize ${
                view === v ? 'bg-white/10 text-[#F2F2F5]' : 'text-[#52525C] hover:text-[#8E8E98]'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === 'map' ? (
        <>
          <TimeSlider
            value={selectedWeek}
            onChange={w => { setSelectedWeek(w); setSelectedNeighborhood(null) }}
            totalWeeks={TOTAL_WEEKS}
          />
          <NeighborhoodMap
            activities={neighborhoodActivities}
            selectedNeighborhood={selectedNeighborhood}
            onSelectNeighborhood={name =>
              setSelectedNeighborhood(prev => (prev === name ? null : name))
            }
          />
          {selectedNeighborhood && selectedEvents.length > 0 && (
            <NeighborhoodDetail neighborhood={selectedNeighborhood} events={selectedEvents} />
          )}
          {neighborhoodActivities.length === 0 && (
            <p className="text-sm text-[#52525C] text-center py-8">
              No friend activity this week — try sliding to another week.
            </p>
          )}
        </>
      ) : (
        <FriendCalendar events={events} />
      )}
    </div>
  )
}
