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
    <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 no-scrollbar">
      <button
        onClick={selectAll}
        className={`shrink-0 rounded-full px-3 py-1 text-sm transition-colors ${
          isAll ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
        }`}
      >
        All sources
      </button>
      {EVENT_SOURCES.map(({ value, label }) => (
        <button
          key={value}
          onClick={() => toggle(value)}
          className={`shrink-0 rounded-full px-3 py-1 text-sm transition-colors ${
            selected.includes(value)
              ? 'bg-gray-900 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          {label}
        </button>
      ))}
      <button
        onClick={() => toggle(FOF_VALUE)}
        className={`shrink-0 rounded-full px-3 py-1 text-sm transition-colors ${
          isFof ? 'bg-purple-700 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
        }`}
      >
        Friends of Friends
      </button>
    </div>
  )
}
