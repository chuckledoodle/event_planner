'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import type { Venue } from '@/lib/venues'

type Props = {
  venues: readonly Venue[]
  selected: string[]
}

export default function VenueFilter({ venues, selected }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const isAll = selected.length === 0

  function toggle(venue: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('venue')
    const next = selected.includes(venue)
      ? selected.filter((v) => v !== venue)
      : [...selected, venue]
    next.forEach((v) => params.append('venue', v))
    router.push(`/discover?${params}`)
  }

  function selectAll() {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('venue')
    router.push(`/discover?${params}`)
  }

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar">
      <button
        onClick={selectAll}
        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
          isAll
            ? 'bg-brand text-white'
            : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
        }`}
      >
        All venues
      </button>
      {venues.map((v) => (
        <button
          key={v}
          onClick={() => toggle(v)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            selected.includes(v)
              ? 'bg-brand text-white'
              : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  )
}
