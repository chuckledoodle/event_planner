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

  if (isProfileComplete(profile.name, user.email ?? '')) redirect('/discover')

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#080D16] px-4">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background: 'radial-gradient(ellipse 60% 40% at 50% 20%, rgba(59,125,216,0.10) 0%, transparent 70%)',
        }}
      />
      <div className="relative w-full max-w-md bg-[#0F1523] border border-white/9 rounded-2xl p-8 shadow-2xl shadow-black/40">
        <div className="mb-8">
          <span className="text-brand font-bold text-sm tracking-[0.18em]" style={{ fontFamily: 'var(--font-cinzel)' }}>ATLAS</span>
          <h1 className="text-2xl font-bold text-[#F2F2F5] mt-2">Welcome — let&apos;s set up your profile</h1>
          <p className="text-sm text-[#8E8E98] mt-2">
            Choose how you&apos;ll appear to friends.
          </p>
        </div>
        <OnboardingForm currentName={profile.name} />
      </div>
    </main>
  )
}

export function isProfileComplete(name: string, email: string): boolean {
  const emailPrefix = email.split('@')[0]
  return name !== emailPrefix && name.trim().length > 0
}
