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
    <nav className="border-b border-white/8 bg-[#131316] px-6 py-4 flex items-center justify-between sticky top-0 z-40 backdrop-blur-sm">
      <div className="flex items-center gap-7">
        <Link href="/friends" className="text-xl font-bold text-brand tracking-tight">
          Turnout
        </Link>
        <NavLinks />
      </div>
      <NavAvatar profilePhotoUrl={profile?.profile_photo_url ?? null} initial={initial} />
    </nav>
  )
}
