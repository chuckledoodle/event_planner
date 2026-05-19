import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AvatarUpload from '@/components/profile/avatar-upload'
import ProfileForm from '@/components/profile/profile-form'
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
      <h1 className="text-xl font-semibold text-gray-900 mb-8">Your profile</h1>
      <div className="space-y-8">
        <AvatarUpload userId={profile.id} currentUrl={profile.profile_photo_url} />
        <ProfileForm user={profile as User} />
        <form action={signOut}>
          <button type="submit" className="text-sm text-red-600 hover:text-red-800">
            Sign out
          </button>
        </form>
      </div>
    </main>
  )
}
