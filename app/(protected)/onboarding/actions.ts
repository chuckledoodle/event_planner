'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

type State = { error?: string }

export async function completeOnboarding(_prev: State, formData: FormData): Promise<State> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const name = (formData.get('name') as string).trim()
  const bio = (formData.get('bio') as string).trim()

  if (!name) return { error: 'Display name is required' }
  if (name.length > 100) return { error: 'Name must be 100 characters or fewer' }
  if (bio.length > 500) return { error: 'Bio must be 500 characters or fewer' }

  const { error } = await supabase
    .from('users')
    .update({ name, bio: bio || null })
    .eq('id', user.id)

  if (error) return { error: error.message }

  redirect('/discover')
}
