'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { EventSource } from '@/types/database'

export async function setEventInterest(eventId: string, status: 'going' | 'interested') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  await supabase
    .from('event_interests')
    .upsert({ user_id: user.id, event_id: eventId, status }, { onConflict: 'user_id,event_id' })

  revalidatePath('/discover')
}

export async function removeEventInterest(eventId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  await supabase
    .from('event_interests')
    .delete()
    .eq('user_id', user.id)
    .eq('event_id', eventId)

  revalidatePath('/discover')
}

export async function createUserEvent(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const dateInput = formData.get('date') as string
  const externalUrl = (formData.get('external_url') as string) || null

  await supabase.from('events').insert({
    title: formData.get('title') as string,
    description: '',
    date: new Date(dateInput).toISOString(),
    venue_name: formData.get('venue_name') as string,
    borough: formData.get('borough') as string,
    external_url: externalUrl,
    source: 'user_created' as EventSource,
    created_by: user.id,
  })

  revalidatePath('/discover')
}
