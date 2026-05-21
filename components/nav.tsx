import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/server'
import NavLinks from './nav-links'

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
        <Link href="/discover" className="text-xl font-bold text-brand tracking-tight">
          Turnout
        </Link>
        <NavLinks />
      </div>
      <Link
        href="/profile"
        className="relative h-9 w-9 overflow-hidden rounded-full bg-white/10 flex items-center justify-center hover:ring-2 hover:ring-brand/50 transition-all"
      >
        {profile?.profile_photo_url ? (
          <Image
            src={profile.profile_photo_url}
            alt="Your profile"
            fill
            className="object-cover"
            unoptimized
          />
        ) : (
          <span className="text-sm font-semibold text-[#F2F2F5]">{initial}</span>
        )}
      </Link>
    </nav>
  )
}
