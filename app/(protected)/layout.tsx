import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import Nav from '@/components/nav'
import { isProfileComplete } from './onboarding/page'

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')

  const headersList = await headers()
  const pathname = headersList.get('x-pathname') ?? headersList.get('next-url') ?? ''
  const skipOnboarding = pathname.startsWith('/onboarding') || pathname.startsWith('/profile')

  if (!skipOnboarding) {
    const { data: profile } = await supabase
      .from('users')
      .select('name')
      .eq('id', user.id)
      .single()

    if (profile && !isProfileComplete(profile.name, user.email ?? '')) {
      redirect('/onboarding')
    }
  }

  return (
    <>
      <Nav />
      {children}
    </>
  )
}
