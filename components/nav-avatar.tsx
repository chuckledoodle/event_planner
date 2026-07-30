'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { signOut } from '@/app/(protected)/profile/actions'

type Props = {
  profilePhotoUrl: string | null
  initial: string
}

export default function NavAvatar({ profilePhotoUrl, initial }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="relative h-9 w-9 overflow-hidden rounded-full bg-white/10 flex items-center justify-center hover:ring-2 hover:ring-brand/50 transition-all"
        aria-label="Account menu"
      >
        {profilePhotoUrl ? (
          <Image src={profilePhotoUrl} alt="Your profile" fill className="object-cover" unoptimized />
        ) : (
          <span className="text-sm font-semibold text-[#F2F2F5]">{initial}</span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-40 rounded-xl border border-white/10 bg-[#162030] shadow-xl overflow-hidden z-50">
          <Link
            href="/my-plans"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 text-sm text-[#F2F2F5] hover:bg-white/5 transition-colors"
          >
            My Plans
          </Link>
          <Link
            href="/chart"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 text-sm text-[#F2F2F5] hover:bg-white/5 transition-colors border-t border-white/8"
          >
            Chart
          </Link>
          <Link
            href="/friends-list"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 text-sm text-[#F2F2F5] hover:bg-white/5 transition-colors border-t border-white/8"
          >
            Friends List
          </Link>
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 text-sm text-[#F2F2F5] hover:bg-white/5 transition-colors border-t border-white/8"
          >
            Settings
          </Link>
          <form action={signOut} className="border-t border-white/8">
            <button
              type="submit"
              className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-white/5 transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
