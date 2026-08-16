import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AvatarUpload from '@/components/profile/avatar-upload'
import ProfileForm from '@/components/profile/profile-form'
import NetworkToggles from '@/components/profile/discoverable-toggle'
import { signOut } from './actions'
import type { User } from '@/types/database'

export default async function ProfilePage() {
  const supabase = await createClient()
  const { data: { user: authUser } } = await supabase.auth.getUser()
  if (!authUser) redirect('/auth/login')

  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', authUser.id)
    .single()

  if (!profile) redirect('/auth/login')

  return (
    <main className="mx-auto max-w-lg px-6 py-10">
      <h1 className="text-xl font-bold text-[#F2F2F5] mb-8">Profile</h1>
      <div className="space-y-8">
        <AvatarUpload userId={profile.id} currentUrl={profile.profile_photo_url} />
        <ProfileForm user={profile as User} />
        <div className="border-t border-white/8 pt-6">
          <NetworkToggles
            initialIsBridge={profile.is_bridge}
            initialIsDiscoverable={profile.is_discoverable}
          />
        </div>
        <div className="pt-4 border-t border-white/8">
          <form action={signOut}>
            <button
              type="submit"
              className="text-sm text-[#52525C] hover:text-red-400 transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </main>
  )
}
