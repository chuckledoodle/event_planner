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
    <nav className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-6">
        <Link href="/discover" className="text-2xl font-bold text-gray-900">Turnout</Link>
        <NavLinks />
      </div>
      <Link
        href="/profile"
        className="relative h-9 w-9 overflow-hidden rounded-full bg-gray-200 flex items-center justify-center hover:opacity-80 transition-opacity"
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
          <span className="text-sm font-medium text-gray-600">{initial}</span>
        )}
      </Link>
    </nav>
  )
}
