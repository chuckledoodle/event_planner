'use client'
import { useTransition, useState } from 'react'
import { toggleFofAllowlist } from '@/app/(protected)/friends/actions'

export default function FofToggle({ friendId, enabled }: { friendId: string; enabled: boolean }) {
  const [optimistic, setOptimistic] = useState(enabled)
  const [pending, startTransition] = useTransition()

  function handleToggle() {
    const next = !optimistic
    setOptimistic(next)
    startTransition(() => toggleFofAllowlist(friendId, next))
  }

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <span className="text-[10px] text-gray-400">FOF</span>
      <button
        onClick={handleToggle}
        disabled={pending}
        aria-label={optimistic ? 'Disable FOF access' : 'Enable FOF access'}
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${
          optimistic ? 'bg-indigo-500' : 'bg-gray-200'
        } ${pending ? 'opacity-50' : ''}`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            optimistic ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  )
}
