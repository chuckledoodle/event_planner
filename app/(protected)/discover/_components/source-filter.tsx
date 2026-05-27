'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { EVENT_SOURCES, MY_EVENTS_VALUE, FRIENDS_VALUE } from '@/lib/sources'

type Props = {
  selected: string[]
}

export default function SourceFilter({ selected }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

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

  const pillClass = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
      active
        ? 'bg-brand text-white'
        : 'bg-white/6 text-[#8E8E98] hover:bg-white/10 hover:text-[#F2F2F5]'
    }`

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar">
      <button onClick={selectAll} className={pillClass(isAll)}>
        All sources
      </button>
      {EVENT_SOURCES.map(({ value, label }) => (
        <button key={value} onClick={() => toggle(value)} className={pillClass(selected.includes(value))}>
          {label}
        </button>
      ))}
      <button onClick={() => toggle(MY_EVENTS_VALUE)} className={pillClass(selected.includes(MY_EVENTS_VALUE))}>
        My Events
      </button>
      <button onClick={() => toggle(FRIENDS_VALUE)} className={pillClass(selected.includes(FRIENDS_VALUE))}>
        Friends
      </button>
    </div>
  )
}
