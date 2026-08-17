'use client'

// Ambient list of interested-but-ticketed events awaiting a firm "I'm going"
// self-report. Only rendered when there's at least one row. Tapping a row's
// button flips status to 'going' server-side, which removes the row on next
// server render (revalidatePath in setEventInterest triggers the reload).

import { Check } from 'lucide-react'
import { useTransition, useState } from 'react'
import { setEventInterest } from '@/app/(protected)/explore/actions'
import type { MyPlanEvent } from '@/components/friends/my-plans-calendar'

type Props = { events: MyPlanEvent[] }

export default function TicketPendingSection({ events }: Props) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
        Ticket pending ({events.length})
      </h2>
      <ul className="space-y-2">
        {events.map(e => (
          <TicketPendingRow key={e.eventId} event={e} />
        ))}
      </ul>
    </section>
  )
}

function TicketPendingRow({ event }: { event: MyPlanEvent }) {
  const [pending, startTransition] = useTransition()
  const [optimisticGoing, setOptimisticGoing] = useState(false)

  if (optimisticGoing) return null

  function handleMarkGoing() {
    setOptimisticGoing(true)
    startTransition(async () => {
      await setEventInterest(event.eventId, 'going')
    })
  }

  const dateLabel = new Date(event.date).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })

  return (
    <li className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#0F1523] px-3 py-2.5">
      <div className="flex-1 min-w-0 space-y-0.5">
        <p className="text-sm font-semibold text-[#F2F2F5] truncate">{event.title}</p>
        <p className="text-[11px] text-[#8E8E98]">{dateLabel}</p>
        {event.venueName && (
          <p className="text-[11px] text-[#52525C] truncate">{event.venueName}</p>
        )}
      </div>
      <button
        onClick={handleMarkGoing}
        disabled={pending}
        className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-[#8E8E98] hover:border-white/25 hover:text-[#F2F2F5] transition-colors disabled:opacity-40"
      >
        <Check size={12} strokeWidth={2.5} />
        I&apos;m going
      </button>
    </li>
  )
}
