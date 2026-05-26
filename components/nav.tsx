import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import NavLinks from './nav-links'
import NavAvatar from './nav-avatar'

export default async function Nav() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let profile = null
  if (user) {
    const { data } = await supabase
      .from('users')
      .select('name, profile_photo_url')
      .eq('id', user.id)
      .single()
    profile = data
  }

  const initial = profile?.name?.charAt(0).toUpperCase() ?? '?'

  return (
    <nav className="border-b border-white/8 bg-[#0F1523] px-6 py-4 flex items-center justify-between sticky top-0 z-40 backdrop-blur-sm">
      <div className="flex items-center gap-7">
        <Link href="/friends" className="flex items-center gap-1.5 group">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
            <circle cx="8" cy="8" r="7" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" className="text-brand" />
            <path d="M8 2L9.2 6.2L8 8L6.8 6.2L8 2Z" fill="#3B7DD8" />
            <path d="M8 14L6.8 9.8L8 8L9.2 9.8L8 14Z" fill="#3B7DD8" fillOpacity="0.35" />
            <path d="M2 8L6.2 6.8L8 8L6.2 9.2L2 8Z" fill="#3B7DD8" fillOpacity="0.35" />
            <path d="M14 8L9.8 9.2L8 8L9.8 6.8L14 8Z" fill="#3B7DD8" />
            <circle cx="8" cy="8" r="1.2" fill="#3B7DD8" />
          </svg>
          <span className="text-[14px] font-bold text-brand tracking-[0.18em]" style={{ fontFamily: 'var(--font-cinzel)' }}>ATLAS</span>
        </Link>
        <NavLinks />
      </div>
      {user ? (
        <NavAvatar profilePhotoUrl={profile?.profile_photo_url ?? null} initial={initial} />
      ) : (
        <Link
          href="/auth/login"
          className="text-sm font-semibold text-brand hover:text-[#2D6EC9] transition-colors"
        >
          Sign in
        </Link>
      )}
    </nav>
  )
}
