'use client'

import { useTransition } from 'react'
import { Star, Check } from 'lucide-react'
import { setEventInterest, removeEventInterest } from '../actions'

type Props = {
  eventId: string
  userInterest: 'going' | 'interested' | null
  extra?: React.ReactNode
  variant?: 'default' | 'icons'
  // When true, only the Interested affordance is rendered. Used for ticketed
  // sources where "Going" would be misleading without a purchased ticket.
  hideGoing?: boolean
}

export default function EventInterestButton({ eventId, userInterest, extra, variant = 'default', hideGoing = false }: Props) {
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

  if (variant === 'icons') {
    return (
      <div className="flex flex-col gap-1.5">
        <button
          aria-label={userInterest === 'interested' ? 'Remove interested' : 'Mark interested'}
          aria-pressed={userInterest === 'interested'}
          onClick={() => handleClick('interested')}
          disabled={pending}
          className={`h-10 w-10 rounded-full flex items-center justify-center transition-all disabled:opacity-40 ${
            userInterest === 'interested'
              ? 'bg-brand/15 text-brand border border-brand/30'
              : 'border border-white/10 text-[#8E8E98] active:bg-white/5'
          }`}
        >
          <Star size={18} className={userInterest === 'interested' ? 'fill-current' : ''} />
        </button>
        {!hideGoing && (
          <button
            aria-label={userInterest === 'going' ? "You're going" : 'Mark going'}
            aria-pressed={userInterest === 'going'}
            onClick={() => handleClick('going')}
            disabled={pending}
            className={`h-10 w-10 rounded-full flex items-center justify-center transition-all disabled:opacity-40 ${
              userInterest === 'going'
                ? 'bg-green-600 text-white border border-green-600'
                : 'border border-white/10 text-[#8E8E98] active:bg-white/5'
            }`}
          >
            <Check size={18} strokeWidth={2.5} />
          </button>
        )}
      </div>
    )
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
      {!hideGoing && (
        <button
          onClick={() => handleClick('going')}
          disabled={pending}
          className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:opacity-40 ${
            userInterest === 'going'
              ? 'bg-green-600 text-white border border-green-600'
              : 'border border-white/10 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
          }`}
        >
          Going
        </button>
      )}
      {extra}
    </div>
  )
}
