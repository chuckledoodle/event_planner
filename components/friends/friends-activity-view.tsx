'use client'
import { useState, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import TimeSlider from './time-slider'
import FriendCalendar from './friend-calendar'
import type { FriendActivityEvent } from './friend-calendar'
import type { NeighborhoodActivity } from './neighborhood-map'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'
import { MOCK_FRIEND_ACTIVITY } from '@/lib/mock-friend-activity'
import NeighborhoodEventCard from './neighborhood-event-card'

const APPROVED_SET = new Set<string>(APPROVED_NEIGHBORHOODS)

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
  userInterestsByEventId,
}: {
  neighborhood: string
  events: FriendActivityEvent[]
  userInterestsByEventId: Record<string, 'going' | 'interested'>
}) {
  const seen = new Set<string>()
  const uniqueEvents = events.filter(e => {
    if (seen.has(e.eventId)) return false
    seen.add(e.eventId)
    return true
  })

  return (
    <div className="rounded-xl border border-white/10 bg-[#162030] p-4 space-y-3">
      <h3 className="text-sm font-semibold text-[#F2F2F5]">{neighborhood}</h3>
      <div className="space-y-2">
        {uniqueEvents.map(e => (
          <NeighborhoodEventCard
            key={e.eventId}
            event={e}
            allAttendees={events.filter(ev => ev.eventId === e.eventId)}
            userInterest={userInterestsByEventId[e.eventId] ?? null}
          />
        ))}
      </div>
    </div>
  )
}

type Props = {
  events: FriendActivityEvent[]
  hasFriends: boolean
  userInterestsByEventId?: Record<string, 'going' | 'interested'>
}

export default function FriendsActivityView({ events: realEvents, hasFriends, userInterestsByEventId = {} }: Props) {
  const hasMapableEvents = realEvents.some(e => e.neighborhood && APPROVED_SET.has(e.neighborhood))
  const events = hasMapableEvents ? realEvents : MOCK_FRIEND_ACTIVITY
  const isDemo = !hasMapableEvents
  const [view, setView] = useState<'map' | 'calendar'>('map')
  const [selectedWeek, setSelectedWeek] = useState(0)
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string | null>(null)
  const [friendsOnly, setFriendsOnly] = useState(false)

  const { start, end } = useMemo(() => getWeekBounds(selectedWeek), [selectedWeek])

  const weekEvents = useMemo(
    () => events.filter(e => { const d = new Date(e.date); return d >= start && d < end }),
    [events, start, end],
  )

  const filteredEvents = useMemo(() => {
    if (!friendsOnly) return weekEvents
    const friendEventIds = new Set(weekEvents.filter(e => e.isFriend !== false).map(e => e.eventId))
    return weekEvents.filter(e => friendEventIds.has(e.eventId))
  }, [weekEvents, friendsOnly])

  const neighborhoodActivities = useMemo((): NeighborhoodActivity[] => {
    const map = new Map<string, NeighborhoodActivity>()
    for (const e of filteredEvents) {
      if (!e.neighborhood || !APPROVED_SET.has(e.neighborhood)) continue
      if (!map.has(e.neighborhood)) map.set(e.neighborhood, { name: e.neighborhood, going: [], interested: [] })
      const bucket = map.get(e.neighborhood)!
      if (e.status === 'going') bucket.going.push(e)
      else bucket.interested.push(e)
    }
    return Array.from(map.values())
  }, [filteredEvents])

  const selectedEvents = useMemo(
    () => selectedNeighborhood ? filteredEvents.filter(e => e.neighborhood === selectedNeighborhood) : [],
    [filteredEvents, selectedNeighborhood],
  )

  if (!hasFriends) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-2xl">👥</p>
        <p className="text-sm font-medium text-[#F2F2F5]">Add friends to see where your crew is going</p>
        <p className="text-xs text-[#52525C]">Their event activity will appear here on the map.</p>
        <Link
          href="/friends?tab=friends"
          className="inline-block mt-2 rounded-xl bg-brand hover:bg-[#2D6EC9] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Add friends
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[#52525C] uppercase tracking-wider">Activity</span>
          {isDemo && (
            <span className="text-[10px] font-medium text-[#52525C] border border-white/10 rounded px-1.5 py-0.5">
              preview
            </span>
          )}
        </div>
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
          <div className="flex items-center justify-between">
            <TimeSlider
              value={selectedWeek}
              onChange={w => { setSelectedWeek(w); setSelectedNeighborhood(null) }}
              totalWeeks={TOTAL_WEEKS}
            />
            <button
              type="button"
              role="switch"
              aria-checked={friendsOnly}
              onClick={() => { setFriendsOnly(v => !v); setSelectedNeighborhood(null) }}
              className="flex items-center gap-2 shrink-0 ml-3"
            >
              <span className="text-[11px] text-[#52525C] whitespace-nowrap">Friends only</span>
              <span className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${friendsOnly ? 'bg-brand' : 'bg-white/10'}`}>
                <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-200 ${friendsOnly ? 'translate-x-4' : 'translate-x-0'}`} />
              </span>
            </button>
          </div>
          <NeighborhoodMap
            activities={neighborhoodActivities}
            selectedNeighborhood={selectedNeighborhood}
            onSelectNeighborhood={name =>
              setSelectedNeighborhood(prev => (prev === name ? null : name))
            }
          />
          {selectedNeighborhood && selectedEvents.length > 0 && (
            <NeighborhoodDetail neighborhood={selectedNeighborhood} events={selectedEvents} userInterestsByEventId={userInterestsByEventId} />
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
