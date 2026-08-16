'use client'

import { useState, useTransition } from 'react'
import { updateIsBridge, updateIsDiscoverable } from '@/app/(protected)/profile/actions'

// Two independent privacy toggles that both live on Settings. See migration
// 20260810120000_add_is_discoverable_to_users.sql for the semantic split.
type Props = {
  initialIsBridge: boolean
  initialIsDiscoverable: boolean
}

export default function NetworkToggles({ initialIsBridge, initialIsDiscoverable }: Props) {
  return (
    <div className="space-y-6">
      <ToggleRow
        label="Be a bridge"
        initialValue={initialIsBridge}
        update={updateIsBridge}
        tooltip={
          <>
            When on, your friends who don&apos;t know each other can discover each other through you — they&apos;ll see &quot;via [your name]&quot; in their friend-of-friend list.
            <br /><br />
            You always appear as the connection — never hidden. Turn off to stop introducing people in your network to each other.
          </>
        }
      />
      <ToggleRow
        label="Discoverable to friends-of-friends"
        initialValue={initialIsDiscoverable}
        update={updateIsDiscoverable}
        tooltip={
          <>
            When on, people who share a mutual friend with you can see you and your events in their friend-of-friend list.
            <br /><br />
            Turn off to be visible only to your direct friends.
          </>
        }
      />
    </div>
  )
}

function ToggleRow({
  label,
  initialValue,
  update,
  tooltip,
}: {
  label: string
  initialValue: boolean
  update: (value: boolean) => Promise<{ error?: string }>
  tooltip: React.ReactNode
}) {
  const [enabled, setEnabled] = useState(initialValue)
  const [isPending, startTransition] = useTransition()

  function handleToggle() {
    const next = !enabled
    setEnabled(next)
    startTransition(async () => {
      const result = await update(next)
      if (result.error) setEnabled(!next)
    })
  }

  return (
    <div className="flex items-center justify-between py-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-[#F2F2F5]">{label}</span>
        <div className="relative group">
          <button
            type="button"
            className="w-4 h-4 rounded-full border border-white/20 flex items-center justify-center text-[#52525C] hover:text-[#8E8E98] hover:border-white/40 transition-colors"
            aria-label={`What is ${label}?`}
          >
            <span className="text-[10px] font-bold leading-none">i</span>
          </button>
          <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 rounded-xl bg-[#162030] border border-white/10 px-3 py-2.5 text-xs text-[#8E8E98] leading-relaxed opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow-xl">
            {tooltip}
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
