'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { EventSource } from '@/types/database'
import { parseEventHtml, type ParsedEventData } from '@/lib/parse-event-url'
import { forwardGeocode } from '@/lib/neighborhoods'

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
  const dateInput = formData.get('date') as string
  const description = (formData.get('description') as string | null)?.trim() || null
  const coverImageUrl = (formData.get('cover_image_url') as string | null)?.trim() || null
  const streetAddress = (formData.get('street_address') as string | null)?.trim() || null
  let neighborhood = (formData.get('neighborhood') as string | null)?.trim() || null
  const seriesName = (formData.get('series_name') as string | null)?.trim() || null
  const seriesCadence = (formData.get('series_cadence') as string | null)?.trim() || null

  if (!title || title.length > 200) return { error: 'Title is required (max 200 chars)' }
  if (!venueName || venueName.length > 200) return { error: 'Venue is required (max 200 chars)' }
  if (streetAddress && streetAddress.length > 300) return { error: 'Address is too long (max 300 chars)' }
  if (!dateInput) return { error: 'Date is required' }

  const date = new Date(dateInput)
  if (isNaN(date.getTime())) return { error: 'Invalid date' }
  if (date < new Date()) return { error: 'Date must be in the future' }

  let latitude: number | null = null
  let longitude: number | null = null

  if (streetAddress) {
    const geo = await forwardGeocode(streetAddress)
    if (geo) {
      latitude = geo.lat
      longitude = geo.lng
      if (!neighborhood && geo.neighborhood) neighborhood = geo.neighborhood
    }
  }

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

  const { error: insertError } = await supabase.from('events').insert({
    title,
    description: description ?? '',
    date: date.toISOString(),
    venue_name: venueName,
    neighborhood,
    latitude,
    longitude,
    cover_image_url: coverImageUrl,
    source: 'user_created' as EventSource,
    created_by: user.id,
    series_id: seriesId,
  })

  if (insertError) return { error: insertError.message }

  revalidatePath('/discover')
  return {}
}

const BLOCKED_HOSTS = /^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0)/

export async function parseEventUrl(url: string): Promise<{ data?: ParsedEventData; error?: string }> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { error: 'Invalid URL' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { error: 'URL must be http or https' }
  if (BLOCKED_HOSTS.test(parsed.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(parsed.hostname)) {
    return { error: 'URL not allowed' }
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EventPlanner/1.0; +https://eventplanner.app)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { error: `Could not fetch page (${res.status})` }
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('text/html')) return { error: 'URL does not point to an HTML page' }
    const html = await res.text()
    const data = parseEventHtml(html, url)
    if (data.street_address) {
      const geo = await forwardGeocode(data.street_address)
      if (geo?.neighborhood) data.neighborhood = geo.neighborhood
    }
    return { data }
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') return { error: 'Request timed out' }
    return { error: 'Failed to fetch event details' }
  }
}
