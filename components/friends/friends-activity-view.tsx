'use client'
import { useState, useMemo, useEffect } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import TimeSlider from './time-slider'
import type { FriendActivityEvent } from './friend-calendar'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'
import { MOCK_FRIEND_ACTIVITY } from '@/lib/mock-friend-activity'
import type { PinMode, OwnEvent } from './event-pin-map'

const APPROVED_SET = new Set<string>(APPROVED_NEIGHBORHOODS)

const EventPinMap = dynamic(() => import('./event-pin-map'), { ssr: false })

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

type Props = {
  events: FriendActivityEvent[]
  myOwnEvents?: OwnEvent[]
  hasFriends: boolean
  userInterestsByEventId?: Record<string, 'going' | 'interested'>
}

export default function FriendsActivityView({ events: realEvents, myOwnEvents = [], hasFriends, userInterestsByEventId = {} }: Props) {
  const hasMapableEvents = realEvents.some(e => e.neighborhood && APPROVED_SET.has(e.neighborhood))
  const events = hasMapableEvents ? realEvents : MOCK_FRIEND_ACTIVITY
  const [selectedWeek, setSelectedWeek] = useState(0)
  const [pinMode, setPinMode] = useState<PinMode>('category')

  const router = useRouter()
  const searchParams = useSearchParams()
  const highlightId = searchParams.get('highlight')
  const [outOfRangeToast, setOutOfRangeToast] = useState<string | null>(null)

  // On mount / when the highlight param changes: find the event, jump the
  // slider to its week, and set a timer to strip the param from the URL so
  // the highlight fades after a few seconds and doesn't re-fire on refresh.
  useEffect(() => {
    if (!highlightId) return
    const match =
      events.find(e => e.eventId === highlightId) ??
      myOwnEvents.find(e => e.eventId === highlightId)

    if (!match) {
      setOutOfRangeToast('Event added — refresh to see it on the map.')
    } else {
      const eventDate = new Date(match.date)
      const now = new Date()
      const startOfThisWeek = new Date(now)
      startOfThisWeek.setDate(now.getDate() - now.getDay())
      startOfThisWeek.setHours(0, 0, 0, 0)
      const diffMs = eventDate.getTime() - startOfThisWeek.getTime()
      const weekIndex = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000))

      if (weekIndex < 0 || weekIndex >= TOTAL_WEEKS) {
        setOutOfRangeToast(
          `Event added for ${eventDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — outside the current ${TOTAL_WEEKS}-week view.`,
        )
      } else {
        setSelectedWeek(weekIndex)
      }
    }

    // Clear the URL param after ~2s so the highlight naturally fades and a
    // refresh doesn't re-trigger the flow.
    const t = setTimeout(() => {
      router.replace('/friends', { scroll: false })
      setOutOfRangeToast(null)
    }, 2000)
    return () => clearTimeout(t)
  }, [highlightId, events, myOwnEvents, router])

  const { start, end } = useMemo(() => getWeekBounds(selectedWeek), [selectedWeek])

  const weekEvents = useMemo(
    () => events.filter(e => { const d = new Date(e.date); return d >= start && d < end }),
    [events, start, end],
  )

  const weekMyOwn = useMemo(
    () => myOwnEvents.filter(e => { const d = new Date(e.date); return d >= start && d < end }),
    [myOwnEvents, start, end],
  )

  const uniqueEventCount = useMemo(() => {
    const ids = new Set(weekEvents.map(e => e.eventId))
    for (const m of weekMyOwn) ids.add(m.eventId)
    return ids.size
  }, [weekEvents, weekMyOwn])

  const unmappedEventCount = useMemo(() => {
    const withCoords = new Set(weekEvents.filter(e => e.latitude != null && e.longitude != null).map(e => e.eventId))
    const all = new Set(weekEvents.map(e => e.eventId))
    return all.size - withCoords.size
  }, [weekEvents])

  if (!hasFriends) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-2xl">👥</p>
        <p className="text-sm font-medium text-[#F2F2F5]">Add friends to see where your crew is going</p>
        <p className="text-xs text-[#52525C]">Their event activity will appear here on the map.</p>
        <Link
          href="/friends-list"
          className="inline-block mt-2 rounded-xl bg-brand hover:bg-[#2D6EC9] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Add friends
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="hidden sm:flex sm:items-center sm:justify-between">
        <TimeSlider
          value={selectedWeek}
          onChange={setSelectedWeek}
          totalWeeks={TOTAL_WEEKS}
        />
        <div className="flex items-center gap-4 shrink-0">
          <PinModeToggle pinMode={pinMode} setPinMode={setPinMode} />
        </div>
      </div>

      <div className="relative z-0 -mx-6 sm:mx-0">
        <EventPinMap events={weekEvents} myOwnEvents={weekMyOwn} mode={pinMode} userInterestsByEventId={userInterestsByEventId} highlightEventId={highlightId} />

        {outOfRangeToast && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1002] px-3 py-1.5 rounded-full bg-green-500/90 text-white text-xs font-medium shadow-lg">
            {outOfRangeToast}
          </div>
        )}

        <div className="absolute top-3 right-3 z-[1000] sm:hidden flex flex-col gap-2 items-end">
          <div className="bg-[#0F1523]/85 backdrop-blur-md border border-white/10 rounded-full p-0.5">
            <PinModeToggle pinMode={pinMode} setPinMode={setPinMode} />
          </div>
        </div>

        <div className="absolute bottom-8 left-3 right-3 z-[1000] sm:hidden bg-[#0F1523]/85 backdrop-blur-md border border-white/10 rounded-xl px-3 py-2">
          <TimeSlider
            value={selectedWeek}
            onChange={setSelectedWeek}
            totalWeeks={TOTAL_WEEKS}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#52525C] px-1">
        <span>
          {uniqueEventCount === 0
            ? 'No friend activity this week — try sliding to another week.'
            : `${uniqueEventCount} event${uniqueEventCount === 1 ? '' : 's'} this week`}
        </span>
        {unmappedEventCount > 0 && (
          <span className="italic">
            {unmappedEventCount} not shown (no location data)
          </span>
        )}
      </div>
    </div>
  )
}

function PinModeToggle({ pinMode, setPinMode }: { pinMode: PinMode; setPinMode: (m: PinMode) => void }) {
  return (
    <div className="flex rounded-full border border-white/10 p-0.5 gap-0.5" role="tablist" aria-label="Pin display mode">
      {(['category', 'friend'] as const).map(m => (
        <button
          key={m}
          onClick={() => setPinMode(m)}
          className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider transition-colors ${
            pinMode === m ? 'bg-white/10 text-[#F2F2F5]' : 'text-[#52525C] hover:text-[#8E8E98]'
          }`}
        >
          {m === 'category' ? 'Type' : 'Friends'}
        </button>
      ))}
    </div>
  )
}

