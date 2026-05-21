'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { EVENT_SOURCES } from '@/lib/sources'

const FOF_VALUE = 'friends_of_friends'

type Props = {
  selected: string[]
}

export default function SourceFilter({ selected }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const isFof = selected.includes(FOF_VALUE)
  const isAll = selected.length === 0

  function toggle(value: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('source')
    if (!selected.includes(value)) params.set('source', value)
    router.push(`/discover?${params}`)
  }

  function selectAll() {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('source')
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
        All sources
      </button>
      {EVENT_SOURCES.map(({ value, label }) => (
        <button
          key={value}
          onClick={() => toggle(value)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            selected.includes(value)
              ? 'bg-brand text-white'
              : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
          }`}
        >
          {label}
        </button>
      ))}
      <button
        onClick={() => toggle(FOF_VALUE)}
        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
          isFof
            ? 'bg-brand text-white'
            : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
        }`}
      >
        Friends&apos; Network
      </button>
    </div>
  )
}
