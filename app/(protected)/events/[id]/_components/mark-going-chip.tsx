'use client'

// Firm-commit chip for ticketed events. Sits below the "Get tickets" CTA
// on the event detail page. Elevates (colored + contextual copy) when the
// user has recently tapped "Get tickets" — a soft signal that they went
// through the ticket flow and might now want to mark themselves going.
//
// Elevation flag lives in localStorage keyed by event ID; cleared on unmount
// so the elevated nudge only surfaces on the first return visit.

import { Check } from 'lucide-react'
import { useEffect, useState, useTransition } from 'react'
import { setEventInterest } from '@/app/(protected)/explore/actions'

type Props = {
  eventId: string
  externalUrl: string
  currentInterest: 'going' | 'interested' | null
}

export default function MarkGoingChip({ eventId, externalUrl, currentInterest }: Props) {
  const [pending, startTransition] = useTransition()
  const [elevated, setElevated] = useState(false)
  const [optimisticGoing, setOptimisticGoing] = useState(false)

  const key = `get_tickets_tapped:${eventId}`

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (localStorage.getItem(key)) setElevated(true)
    return () => {
      try { localStorage.removeItem(key) } catch { /* ignore */ }
    }
  }, [key])

  function handleGetTickets() {
    try { localStorage.setItem(key, new Date().toISOString()) } catch { /* ignore */ }
    window.open(externalUrl, '_blank', 'noopener,noreferrer')
  }

  function handleMarkGoing() {
    setOptimisticGoing(true)
    setElevated(false)
    startTransition(async () => {
      await setEventInterest(eventId, 'going')
    })
  }

  // Once server confirms 'going', the optimistic flag isn't needed — parent
  // re-renders with the new currentInterest. Hide the whole chip in that case.
  if (currentInterest === 'going' || optimisticGoing) return null

  return (
    <div className="space-y-3">
      <button
        onClick={handleGetTickets}
        className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand/90 transition-colors"
      >
        Get tickets
        <span aria-hidden="true">↗</span>
      </button>

      <div className="space-y-1.5">
        {elevated && (
          <p className="text-xs font-medium text-[#8E8E98]">
            Got your ticket? Mark yourself going.
          </p>
        )}
        <button
          onClick={handleMarkGoing}
          disabled={pending}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
            elevated
              ? 'bg-green-600 text-white border border-green-600 hover:bg-green-700'
              : 'border border-white/15 bg-white/5 text-[#8E8E98] hover:border-white/25 hover:text-[#F2F2F5]'
          }`}
        >
          <Check size={14} strokeWidth={2.5} />
          I&apos;m going
        </button>
      </div>
    </div>
  )
}
