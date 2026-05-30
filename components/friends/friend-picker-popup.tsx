'use client'

import { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import { fetchMyFriends } from '@/app/(protected)/friends/actions'

type Friend = { id: string; name: string; profile_photo_url: string | null }

type Props = {
  eventId: string
  eventTitle: string
  disabled?: boolean
  buttonClassName?: string
}

export default function FriendPickerPopup({ eventId: _eventId, eventTitle: _eventTitle, disabled, buttonClassName }: Props) {
  const [open, setOpen] = useState(false)
  const [friends, setFriends] = useState<Friend[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState<Set<string>>(new Set())
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  async function handleOpen() {
    if (disabled) return
    setOpen(v => !v)
    if (friends === null && !loading) {
      setLoading(true)
      const data = await fetchMyFriends()
      setFriends(data)
      setLoading(false)
    }
  }

  function handleSend(friendId: string) {
    // TODO: wire up actual notification sending
    setSent(prev => new Set(prev).add(friendId))
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={handleOpen}
        disabled={disabled}
        className={buttonClassName}
      >
        Share
      </button>

      {open && (
        <div className="absolute bottom-[calc(100%+8px)] right-0 z-50 w-56 rounded-xl border border-white/10 bg-[#0F1523] shadow-xl shadow-black/40 overflow-hidden">
          <p className="px-3 pt-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-[#52525C]">
            Share with a friend
          </p>
          {loading ? (
            <p className="px-3 pb-3 text-xs text-[#52525C]">Loading…</p>
          ) : friends && friends.length === 0 ? (
            <p className="px-3 pb-3 text-xs text-[#52525C]">No friends yet.</p>
          ) : (
            <ul className="pb-2">
              {(friends ?? []).map(f => (
                <li key={f.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-white/5 transition-colors">
                  <div className="relative h-7 w-7 rounded-full bg-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                    {f.profile_photo_url ? (
                      <Image src={f.profile_photo_url} alt={f.name} fill className="object-cover" unoptimized />
                    ) : (
                      <span className="text-xs font-semibold text-[#8E8E98]">{f.name.charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <span className="flex-1 text-xs text-[#F2F2F5] truncate">{f.name}</span>
                  {sent.has(f.id) ? (
                    <span className="text-[10px] font-semibold text-green-400 shrink-0">Sent ✓</span>
                  ) : (
                    <button
                      onClick={() => handleSend(f.id)}
                      className="text-[10px] font-semibold text-brand hover:text-[#2D6EC9] transition-colors shrink-0"
                    >
                      Share
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
