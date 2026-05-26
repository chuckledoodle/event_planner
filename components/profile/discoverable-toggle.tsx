'use client'

import { useState } from 'react'

export default function DiscoverableToggle() {
  const [enabled, setEnabled] = useState(false)

  return (
    <div className="flex items-center justify-between py-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-[#F2F2F5]">Discoverable</span>
        <div className="relative group">
          <button
            type="button"
            className="w-4 h-4 rounded-full border border-white/20 flex items-center justify-center text-[#52525C] hover:text-[#8E8E98] hover:border-white/40 transition-colors"
            aria-label="What is Discoverable?"
          >
            <span className="text-[10px] font-bold leading-none">i</span>
          </button>
          <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 rounded-xl bg-[#1C1C21] border border-white/10 px-3 py-2.5 text-xs text-[#8E8E98] leading-relaxed opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow-xl">
            When on, friends of friends can find and view your profile. When off, only your direct friends can see you.
            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#1C1C21]" />
          </div>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={() => setEnabled(v => !v)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-brand/40 ${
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
