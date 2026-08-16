'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

type State = { error?: string; success?: boolean }

export async function uploadAvatar(formData: FormData): Promise<{ url?: string; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const file = formData.get('avatar') as File
  if (!file || file.size === 0) return { error: 'No file provided' }

  // Bucket enforces file_size_limit + allowed_mime_types too — these client checks
  // give friendlier errors before the upload round-trip.
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
  const MAX_BYTES = 5 * 1024 * 1024

  if (!ALLOWED_TYPES.includes(file.type)) return { error: 'File must be a JPEG, PNG, or WebP image' }
  if (file.size > MAX_BYTES) return { error: 'File must be under 5 MB' }

  const bytes = await file.arrayBuffer()
  const path = `${user.id}/avatar`

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, bytes, { contentType: file.type, upsert: true })

  if (uploadError) return { error: uploadError.message }

  const { data } = supabase.storage.from('avatars').getPublicUrl(path)

  const { error: updateError } = await supabase
    .from('users')
    .update({ profile_photo_url: data.publicUrl })
    .eq('id', user.id)

  if (updateError) return { error: updateError.message }

  revalidatePath('/profile')
  return { url: data.publicUrl }
}

export async function updateIsBridge(value: boolean): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('users')
    .update({ is_bridge: value })
    .eq('id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/profile')
  return {}
}

export async function updateIsDiscoverable(value: boolean): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('users')
    .update({ is_discoverable: value })
    .eq('id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/profile')
  return {}
}

export async function signOut(): Promise<never> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/auth/login')
}

export async function updateProfile(_prev: State, formData: FormData): Promise<State> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const name = (formData.get('name') as string).trim()
  const bio = (formData.get('bio') as string).trim()

  if (!name) return { error: 'Name is required' }
  if (name.length > 100) return { error: 'Name must be 100 characters or fewer' }
  if (bio.length > 500) return { error: 'Bio must be 500 characters or fewer' }

  const { error } = await supabase
    .from('users')
    .update({ name, bio: bio || null })
    .eq('id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/profile')
  return { success: true }
}
