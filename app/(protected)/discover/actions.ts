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
  revalidatePath('/friends')
  revalidatePath('/friends?tab=my-plans')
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
  revalidatePath('/friends')
  revalidatePath('/friends?tab=my-plans')
}

export async function createUserEvent(formData: FormData): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const title = (formData.get('title') as string).trim()
  const venueName = (formData.get('venue_name') as string).trim()
  const borough = (formData.get('borough') as string).trim()
  const dateInput = formData.get('date') as string
  const externalUrl = (formData.get('external_url') as string).trim() || null
  const seriesName = (formData.get('series_name') as string | null)?.trim() || null
  const seriesCadence = (formData.get('series_cadence') as string | null)?.trim() || null

  if (!title || title.length > 200) return { error: 'Title is required (max 200 chars)' }
  if (!venueName || venueName.length > 200) return { error: 'Venue is required (max 200 chars)' }
  if (!borough) return { error: 'Borough is required' }
  if (!dateInput) return { error: 'Date is required' }

  const date = new Date(dateInput)
  if (isNaN(date.getTime())) return { error: 'Invalid date' }
  if (date < new Date()) return { error: 'Date must be in the future' }

  let seriesId: string | null = null

  if (seriesName) {
    const { data: series, error: seriesError } = await supabase
      .from('series')
      .insert({ name: seriesName, cadence: seriesCadence, venue_name: venueName, created_by: user.id })
      .select('id')
      .single()
    if (seriesError) return { error: 'Failed to create series' }
    seriesId = series.id
  }

  await supabase.from('events').insert({
    title,
    description: '',
    date: date.toISOString(),
    venue_name: venueName,
    borough,
    external_url: externalUrl,
    source: 'user_created' as EventSource,
    created_by: user.id,
    series_id: seriesId,
  })

  revalidatePath('/discover')
  return {}
}
