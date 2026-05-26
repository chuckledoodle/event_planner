'use client'
import { usePathname, useRouter } from 'next/navigation'

export type Tab = 'activity' | 'friends' | 'my-plans'

const TABS: { id: Tab; label: string }[] = [
  { id: 'activity',  label: 'Activity' },
  { id: 'my-plans',  label: 'My Plans' },
  { id: 'friends',   label: 'Friends List' },
]

export default function TabNav({ activeTab }: { activeTab: Tab }) {
  const router = useRouter()
  const pathname = usePathname()

  function navigate(tab: Tab) {
    router.push(tab === 'activity' ? pathname : `${pathname}?tab=${tab}`)
  }

  return (
    <div className="flex border-b border-white/8">
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          onClick={() => navigate(id)}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
            activeTab === id
              ? 'border-brand text-brand'
              : 'border-transparent text-[#52525C] hover:text-[#8E8E98]'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
