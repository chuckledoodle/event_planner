'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import type { Neighborhood } from '@/lib/neighborhoods'

type Props = {
  neighborhoods: readonly Neighborhood[]
  selected: string[]
}

export default function NeighborhoodFilter({ neighborhoods, selected }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const isAll = selected.length === 0

  function toggle(neighborhood: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('neighborhood')
    const next = selected.includes(neighborhood)
      ? selected.filter((n) => n !== neighborhood)
      : [...selected, neighborhood]
    next.forEach((n) => params.append('neighborhood', n))
    router.push(`/discover?${params}`)
  }

  function selectAll() {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('neighborhood')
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
        All neighborhoods
      </button>
      {neighborhoods.map((n) => (
        <button
          key={n}
          onClick={() => toggle(n)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            selected.includes(n)
              ? 'bg-brand text-white'
              : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
