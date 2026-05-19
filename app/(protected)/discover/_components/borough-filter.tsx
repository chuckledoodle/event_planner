'use client'

import { useRouter, useSearchParams } from 'next/navigation'

type Props = {
  boroughs: readonly string[]
  selected: string[]
}

export default function BoroughFilter({ boroughs, selected }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const isAll = selected.length === 0

  function toggle(borough: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('borough')
    const next = selected.includes(borough)
      ? selected.filter((b) => b !== borough)
      : [...selected, borough]
    next.forEach((b) => params.append('borough', b))
    router.push(`/discover?${params}`)
  }

  function selectAll() {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('borough')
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
        All NYC
      </button>
      {boroughs.map((b) => (
        <button
          key={b}
          onClick={() => toggle(b)}
          className={`shrink-0 rounded-full px-3 py-1 text-sm transition-colors ${
            selected.includes(b)
              ? 'bg-gray-900 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          {b}
        </button>
      ))}
    </div>
  )
}
