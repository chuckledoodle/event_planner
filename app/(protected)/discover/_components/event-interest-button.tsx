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
        className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
          userInterest === 'interested'
            ? 'bg-brand/15 text-brand border border-brand/30'
            : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
        }`}
      >
        Interested
      </button>
      <button
        onClick={() => handleClick('going')}
        disabled={pending}
        className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
          userInterest === 'going'
            ? 'bg-green-500/15 text-green-400 border border-green-500/30'
            : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
        }`}
      >
        Going
      </button>
    </div>
  )
}
