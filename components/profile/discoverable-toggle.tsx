'use client'

import { useState, useTransition } from 'react'
import { updateIsBridge } from '@/app/(protected)/profile/actions'

export default function DiscoverableToggle({ initialValue }: { initialValue: boolean }) {
  const [enabled, setEnabled] = useState(initialValue)
  const [isPending, startTransition] = useTransition()

  function handleToggle() {
    const next = !enabled
    setEnabled(next)
    startTransition(async () => {
      const result = await updateIsBridge(next)
      if (result.error) setEnabled(!next)
    })
  }

  return (
    <div className="flex items-center justify-between py-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-[#F2F2F5]">Be a bridge</span>
        <div className="relative group">
          <button
            type="button"
            className="w-4 h-4 rounded-full border border-white/20 flex items-center justify-center text-[#52525C] hover:text-[#8E8E98] hover:border-white/40 transition-colors"
            aria-label="What is Be a bridge?"
          >
            <span className="text-[10px] font-bold leading-none">i</span>
          </button>
          <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 rounded-xl bg-[#162030] border border-white/10 px-3 py-2.5 text-xs text-[#8E8E98] leading-relaxed opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow-xl">
            When this is on, you can be a bridge between people in your network. If you&apos;re connected to two people who don&apos;t know each other, Our Atlas may introduce them through you — for example, showing &quot;knows [you]&quot; next to someone going to an event.
            <br /><br />
            You&apos;re always named as the bridge, never hidden. Turn this off if you&apos;d rather not connect people in your network to each other.
            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#162030]" />
          </div>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={handleToggle}
        disabled={isPending}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-brand/40 disabled:opacity-60 ${
          enabled ? 'bg-brand' : 'bg-white/10'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${
            enabled ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}
