'use client'
import { usePathname, useRouter } from 'next/navigation'

type Tab = 'activity' | 'friends'

const TABS: { id: Tab; label: string }[] = [
  { id: 'activity', label: 'Activity' },
  { id: 'friends', label: 'Friends' },
]

export default function TabNav({ activeTab }: { activeTab: Tab }) {
  const router = useRouter()
  const pathname = usePathname()

  function navigate(tab: Tab) {
    router.push(tab === 'activity' ? pathname : `${pathname}?tab=${tab}`)
  }

  return (
    <div className="flex border-b border-gray-200">
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          onClick={() => navigate(id)}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === id
              ? 'border-gray-900 text-gray-900'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
