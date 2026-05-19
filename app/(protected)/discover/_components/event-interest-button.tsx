'use client'

import { useTransition } from 'react'
import { setEventInterest, removeEventInterest } from '../actions'

type Props = {
  eventId: string
  userInterest: 'going' | 'interested' | null
}

export default function EventInterestButton({ eventId, userInterest }: Props) {
  const [pending, startTransition] = useTransition()

  function handleClick(status: 'going' | 'interested') {
    startTransition(async () => {
      if (userInterest === status) {
        await removeEventInterest(eventId)
      } else {
        await setEventInterest(eventId, status)
      }
    })
  }

  return (
    <div className="flex gap-2">
      <button
        onClick={() => handleClick('interested')}
        disabled={pending}
        className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
          userInterest === 'interested'
            ? 'bg-indigo-600 text-white'
            : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
        }`}
      >
        Interested
      </button>
      <button
        onClick={() => handleClick('going')}
        disabled={pending}
        className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
          userInterest === 'going'
            ? 'bg-green-600 text-white'
            : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
        }`}
      >
        Going
      </button>
    </div>
  )
}
