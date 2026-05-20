import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import OnboardingForm from './onboarding-form'

export default async function OnboardingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: profile } = await supabase
    .from('users')
    .select('name, bio, profile_photo_url')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/auth/login')

  // If profile is already complete, skip onboarding
  if (isProfileComplete(profile.name, user.email ?? '')) redirect('/discover')

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
        <h1 className="text-2xl font-semibold text-gray-900 mb-1">Welcome to Turnout</h1>
        <p className="text-sm text-gray-500 mb-8">Set your display name so friends can find you.</p>
        <OnboardingForm currentName={profile.name} />
      </div>
    </main>
  )
}

export function isProfileComplete(name: string, email: string): boolean {
  const emailPrefix = email.split('@')[0]
  return name !== emailPrefix && name.trim().length > 0
}
