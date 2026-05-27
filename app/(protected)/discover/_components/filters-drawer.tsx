'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { Neighborhood } from '@/lib/neighborhoods'
import type { Venue } from '@/lib/venues'
import { EVENT_SOURCES, MY_EVENTS_VALUE, FRIENDS_VALUE } from '@/lib/sources'
import { TIME_RANGE_OPTIONS, type TimeRangeKey } from '@/lib/time-ranges'

type Props = {
  neighborhoods: readonly Neighborhood[]
  venues: readonly Venue[]
  selectedNeighborhoods: string[]
  selectedVenues: string[]
  selectedSources: string[]
  selectedTimeRange: string
  selectedDateFrom: string
  selectedDateTo: string
}

const ALL_SOURCES = [
  ...EVENT_SOURCES,
  { value: MY_EVENTS_VALUE, label: 'My Events' },
  { value: FRIENDS_VALUE, label: 'Friends' },
]

export default function FiltersDrawer({
  neighborhoods,
  venues,
  selectedNeighborhoods,
  selectedVenues,
  selectedSources,
  selectedTimeRange,
  selectedDateFrom,
  selectedDateTo,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [open, setOpen] = useState(false)
  const [pendingNeighborhoods, setPendingNeighborhoods] = useState(selectedNeighborhoods)
  const [pendingVenues, setPendingVenues] = useState(selectedVenues)
  const [pendingSources, setPendingSources] = useState(selectedSources)
  const [pendingTimeRange, setPendingTimeRange] = useState(selectedTimeRange)
  const [pendingDateFrom, setPendingDateFrom] = useState(selectedDateFrom)
  const [pendingDateTo, setPendingDateTo] = useState(selectedDateTo)

  useEffect(() => {
    if (open) {
      setPendingNeighborhoods(selectedNeighborhoods)
      setPendingVenues(selectedVenues)
      setPendingSources(selectedSources)
      setPendingTimeRange(selectedTimeRange)
      setPendingDateFrom(selectedDateFrom)
      setPendingDateTo(selectedDateTo)
    }
  }, [open, selectedNeighborhoods, selectedVenues, selectedSources, selectedTimeRange, selectedDateFrom, selectedDateTo])

  const activeCount =
    selectedNeighborhoods.length +
    selectedVenues.length +
    selectedSources.length +
    (selectedTimeRange ? 1 : 0)

  const customRangeReady = pendingTimeRange === 'custom' && pendingDateFrom && pendingDateTo && pendingDateFrom <= pendingDateTo

  const pendingCount =
    pendingNeighborhoods.length +
    pendingVenues.length +
    pendingSources.length +
    (pendingTimeRange && pendingTimeRange !== 'custom' ? 1 : customRangeReady ? 1 : 0)

  function toggleNeighborhood(n: string) {
    setPendingNeighborhoods(prev => prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n])
  }

  function toggleVenue(v: string) {
    setPendingVenues(prev => prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v])
  }

  function toggleSource(s: string) {
    setPendingSources(prev => prev.includes(s) ? [] : [s])
  }

  function toggleTimeRange(key: TimeRangeKey | 'custom') {
    setPendingTimeRange(prev => prev === key ? '' : key)
  }

  function apply() {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('neighborhood')
    params.delete('venue')
    params.delete('source')
    params.delete('timeRange')
    params.delete('dateFrom')
    params.delete('dateTo')
    pendingNeighborhoods.forEach(n => params.append('neighborhood', n))
    pendingVenues.forEach(v => params.append('venue', v))
    pendingSources.forEach(s => params.set('source', s))
    if (pendingTimeRange === 'custom' && customRangeReady) {
      params.set('timeRange', 'custom')
      params.set('dateFrom', pendingDateFrom)
      params.set('dateTo', pendingDateTo)
    } else if (pendingTimeRange && pendingTimeRange !== 'custom') {
      params.set('timeRange', pendingTimeRange)
    }
    router.push(`/discover?${params}`)
    setOpen(false)
  }

  function clearAll() {
    setPendingNeighborhoods([])
    setPendingVenues([])
    setPendingSources([])
    setPendingTimeRange('')
    setPendingDateFrom('')
    setPendingDateTo('')
  }

  const pillClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
      active
        ? 'bg-brand text-white'
        : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
    }`

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
          activeCount > 0
            ? 'bg-brand text-white'
            : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
        }`}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="8" y1="12" x2="16" y2="12" />
          <line x1="11" y1="18" x2="13" y2="18" />
        </svg>
        Filters
        {activeCount > 0 && (
          <span className="bg-white/25 rounded-full w-4 h-4 flex items-center justify-center text-[10px] font-bold leading-none">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      <div
        className={`fixed bottom-0 left-0 right-0 z-50 bg-[#0F1523] rounded-t-2xl border-t border-white/10 transition-transform duration-300 ease-out ${
          open ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-white/15" />
        </div>

        <div className="flex items-center justify-between px-6 pt-3 pb-4 border-b border-white/8">
          <h2 className="text-base font-semibold text-[#F2F2F5]">Filters</h2>
          <button
            onClick={() => setOpen(false)}
            className="text-[#52525C] hover:text-[#8E8E98] transition-colors p-1"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto max-h-[60vh] px-6 py-5 space-y-6">
          <section>
            <h3 className="text-[11px] font-semibold text-[#52525C] uppercase tracking-wider mb-3">When</h3>
            <div className="flex flex-wrap gap-2">
              {TIME_RANGE_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => toggleTimeRange(value)}
                  className={pillClass(pendingTimeRange === value)}
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => toggleTimeRange('custom')}
                className={pillClass(pendingTimeRange === 'custom')}
              >
                Custom range
              </button>
            </div>
            {pendingTimeRange === 'custom' && (
              <div className="flex items-center gap-2 mt-3">
                <input
                  type="date"
                  value={pendingDateFrom}
                  onChange={e => setPendingDateFrom(e.target.value)}
                  className="flex-1 bg-white/6 text-[#F2F2F5] text-xs rounded-xl px-3 py-2 border border-white/10 focus:outline-none focus:border-brand [color-scheme:dark]"
                />
                <span className="text-[#52525C] text-xs shrink-0">to</span>
                <input
                  type="date"
                  value={pendingDateTo}
                  min={pendingDateFrom || undefined}
                  onChange={e => setPendingDateTo(e.target.value)}
                  className="flex-1 bg-white/6 text-[#F2F2F5] text-xs rounded-xl px-3 py-2 border border-white/10 focus:outline-none focus:border-brand [color-scheme:dark]"
                />
              </div>
            )}
          </section>

          <section>
            <h3 className="text-[11px] font-semibold text-[#52525C] uppercase tracking-wider mb-3">Source</h3>
            <div className="flex flex-wrap gap-2">
              {ALL_SOURCES.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => toggleSource(value)}
                  className={pillClass(pendingSources.includes(value))}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-[11px] font-semibold text-[#52525C] uppercase tracking-wider mb-3">Neighborhood</h3>
            <div className="flex flex-wrap gap-2">
              {neighborhoods.map(n => (
                <button
                  key={n}
                  onClick={() => toggleNeighborhood(n)}
                  className={pillClass(pendingNeighborhoods.includes(n))}
                >
                  {n}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-[11px] font-semibold text-[#52525C] uppercase tracking-wider mb-3">Venue</h3>
            <div className="flex flex-wrap gap-2">
              {venues.map(v => (
                <button
                  key={v}
                  onClick={() => toggleVenue(v)}
                  className={pillClass(pendingVenues.includes(v))}
                >
                  {v}
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-white/8 flex items-center gap-3">
          <button
            onClick={clearAll}
            disabled={pendingCount === 0}
            className="flex-1 rounded-full py-2.5 text-sm font-semibold text-[#8E8E98] border border-white/10 hover:bg-white/6 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Clear all
          </button>
          <button
            onClick={apply}
            className="flex-[2] rounded-full py-2.5 text-sm font-semibold bg-brand text-white hover:opacity-90 transition-opacity"
          >
            Show results
          </button>
        </div>
      </div>
    </>
  )
}
