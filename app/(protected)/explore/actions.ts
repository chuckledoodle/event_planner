'use server'

import { revalidatePath } from 'next/cache'
import { generateObject } from 'ai'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { EventSource } from '@/types/database'
import { parseEventHtml, type ParsedEventData } from '@/lib/parse-event-url'
import { forwardGeocode, forwardVenueLookup, reverseGeocode, NEIGHBORHOOD_CENTROIDS } from '@/lib/neighborhoods'
import { lookupCuratedVenue } from '@/lib/venues'
import { classifyEvent } from '@/lib/event-categories'

export async function setEventInterest(eventId: string, status: 'going' | 'interested') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  await supabase
    .from('event_interests')
    .upsert({ user_id: user.id, event_id: eventId, status }, { onConflict: 'user_id,event_id' })

  revalidatePath('/explore')
  revalidatePath('/friends')
  revalidatePath('/my-plans')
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

  revalidatePath('/explore')
  revalidatePath('/friends')
  revalidatePath('/my-plans')
}

export async function createUserEvent(formData: FormData): Promise<{ error?: string; eventId?: string; eventDate?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const title = (formData.get('title') as string).trim()
  const venueName = (formData.get('venue_name') as string | null)?.trim() || null
  const dateInput = formData.get('date') as string
  const description = (formData.get('description') as string | null)?.trim() || null
  const coverImageUrl = (formData.get('cover_image_url') as string | null)?.trim() || null
  const streetAddress = (formData.get('street_address') as string | null)?.trim() || null
  let neighborhood = (formData.get('neighborhood') as string | null)?.trim() || null
  const seriesName = (formData.get('series_name') as string | null)?.trim() || null
  const seriesCadence = (formData.get('series_cadence') as string | null)?.trim() || null
  const visibilityInput = (formData.get('visibility') as string | null) ?? 'friends_only'
  const visibility: 'friends_only' | 'friends_of_friends' | 'public' =
    visibilityInput === 'public' || visibilityInput === 'friends_of_friends'
      ? visibilityInput
      : 'friends_only'

  if (!title || title.length > 200) return { error: 'Title is required (max 200 chars)' }
  if (venueName && venueName.length > 200) return { error: 'Venue is too long (max 200 chars)' }
  if (streetAddress && streetAddress.length > 300) return { error: 'Address is too long (max 300 chars)' }
  if (!dateInput) return { error: 'Date is required' }

  const date = new Date(dateInput)
  if (isNaN(date.getTime())) return { error: 'Invalid date' }
  if (date < new Date()) return { error: 'Date must be in the future' }

  // Geocoding chain: address → curated venue → live venue POI → neighborhood
  // centroid. Curated table (lib/venues.ts) sits before the live Mapbox call
  // to avoid ambiguous-name misses (e.g., "Terminal 5" resolving to JFK
  // instead of the Hell's Kitchen music venue).
  let latitude: number | null = null
  let longitude: number | null = null
  let coordSource: 'address' | 'venue-curated' | 'venue-live' | 'neighborhood' | 'none' = 'none'

  if (streetAddress) {
    const geo = await forwardGeocode(streetAddress)
    if (geo) {
      latitude = geo.lat
      longitude = geo.lng
      coordSource = 'address'
      if (!neighborhood && geo.neighborhood) neighborhood = geo.neighborhood
    }
  }

  if (latitude === null && venueName) {
    const curated = lookupCuratedVenue(venueName)
    if (curated) {
      latitude = curated.lat
      longitude = curated.lng
      coordSource = 'venue-curated'
      if (!neighborhood) {
        const labels = await reverseGeocode(curated.lat, curated.lng)
        neighborhood = labels?.neighborhood ?? null
      }
    }
  }

  if (latitude === null && venueName) {
    const geo = await forwardVenueLookup(venueName)
    if (geo) {
      latitude = geo.lat
      longitude = geo.lng
      coordSource = 'venue-live'
      if (!neighborhood && geo.neighborhood) neighborhood = geo.neighborhood
    }
  }

  if (latitude === null && neighborhood) {
    const centroid = NEIGHBORHOOD_CENTROIDS[neighborhood]
    if (centroid) {
      latitude = centroid.lat
      longitude = centroid.lng
      coordSource = 'neighborhood'
    }
  }

  console.log('[event-create-geocode]', JSON.stringify({
    source: coordSource,
    hasAddress: !!streetAddress,
    hasVenue: !!venueName,
    hasNeighborhood: !!neighborhood,
  }))

  if (latitude === null || longitude === null) {
    return { error: 'We couldn\'t place this event on the map. Add a street address or pick a neighborhood so it can appear for your friends.' }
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

  const { data: insertedEvent, error: insertError } = await supabase.from('events').insert({
    title,
    description: description ?? '',
    date: date.toISOString(),
    venue_name: venueName,
    street_address: streetAddress,
    neighborhood,
    latitude,
    longitude,
    cover_image_url: coverImageUrl,
    source: 'user_created' as EventSource,
    created_by: user.id,
    series_id: seriesId,
    visibility,
    category: classifyEvent({ title, venueName, source: 'user_created' }),
  }).select('id').single()

  if (insertError) return { error: insertError.message }

  // Auto-RSVP the creator as "going" so the event shows up on their Friends
  // map immediately — matches the mental model that adding an event implies
  // attending it. Users can still un-RSVP after the fact.
  await supabase.from('event_interests').insert({
    user_id: user.id,
    event_id: insertedEvent.id,
    status: 'going',
  })

  revalidatePath('/explore')
  revalidatePath('/friends')
  revalidatePath('/my-plans')
  return { eventId: insertedEvent.id, eventDate: date.toISOString() }
}

const BLOCKED_HOSTS = /^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0)/

// Structured log line — grep Vercel logs with `event-import` to inspect the
// mix of hosts users paste and where extraction fails. Logs host only, never
// full URL, to avoid leaking path/query params that might carry identifiers.
function logImport(payload: Record<string, unknown>) {
  console.log('[event-import]', JSON.stringify(payload))
}

export async function parseEventUrl(url: string): Promise<{ data?: ParsedEventData; error?: string }> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    logImport({ outcome: 'invalid-url' })
    return { error: 'That doesn\'t look like a valid link.' }
  }

  const host = parsed.hostname.replace(/^www\./, '')

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    logImport({ host, outcome: 'bad-protocol' })
    return { error: 'Link must start with http:// or https://' }
  }
  if (BLOCKED_HOSTS.test(parsed.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(parsed.hostname)) {
    logImport({ host, outcome: 'blocked' })
    return { error: 'That link isn\'t allowed.' }
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EventPlanner/1.0; +https://eventplanner.app)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      logImport({ host, outcome: 'fetch-not-ok', status: res.status })
      return { error: `The page wouldn't load (status ${res.status}). Please fill in the fields below.` }
    }
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('text/html')) {
      logImport({ host, outcome: 'not-html', contentType })
      return { error: 'That link doesn\'t point to a webpage we can read.' }
    }
    const html = await res.text()
    const data = parseEventHtml(html, url)
    const extracted = (['title', 'date', 'venue_name', 'description', 'street_address'] as const).filter(k => data[k])
    // Some sites (Sofar Sounds and other single-page apps) serve an empty
    // HTML shell — the event data is client-rendered, so a server-side fetch
    // sees nothing. Surface a clear message rather than a silent "success".
    if (extracted.length === 0) {
      logImport({ host, outcome: 'empty-shell', htmlLength: html.length })
      return { error: 'We couldn\'t find event details on that page. Please fill in the fields below.' }
    }
    if (data.street_address) {
      const geo = await forwardGeocode(data.street_address)
      if (geo?.neighborhood) data.neighborhood = geo.neighborhood
    }
    logImport({ host, outcome: 'ok', extracted })
    return { data }
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') {
      logImport({ host, outcome: 'timeout' })
      return { error: 'The page took too long to load. Please fill in the fields below.' }
    }
    logImport({ host, outcome: 'fetch-error', message: e instanceof Error ? e.message : 'unknown' })
    return { error: 'We couldn\'t reach that page. Please fill in the fields below.' }
  }
}

// Natural-language capture: user describes an event in free text, we ask a
// small vision-capable model to extract structured fields. Routes through the
// Vercel AI Gateway (AI_GATEWAY_API_KEY, auto-provisioned in prod).
const ExtractedEventSchema = z.object({
  title: z.string().nullish(),
  date: z.string().nullish().describe(
    'Datetime-local format YYYY-MM-DDTHH:mm with no timezone suffix. ' +
    'Resolve relative dates ("next Friday", "tomorrow", "this weekend") ' +
    'against the current time given below. If time-of-day is not specified, ' +
    'omit the time and return date only as YYYY-MM-DDT00:00. If the year is ' +
    'not specified, pick the next future occurrence.'
  ),
  venue_name: z.string().nullish(),
  street_address: z.string().nullish(),
  neighborhood: z.string().nullish().describe('NYC neighborhood name if mentioned, e.g. Bushwick, Williamsburg.'),
  description: z.string().nullish(),
})

const MAX_TEXT_LENGTH = 2000

function logTextParse(payload: Record<string, unknown>) {
  console.log('[event-text-parse]', JSON.stringify(payload))
}

export async function parseEventText(text: string): Promise<{ data?: ParsedEventData; error?: string }> {
  const trimmed = text.trim()
  if (trimmed.length < 5) {
    logTextParse({ outcome: 'too-short', length: trimmed.length })
    return { error: 'Please describe the event in a bit more detail.' }
  }
  if (trimmed.length > MAX_TEXT_LENGTH) {
    logTextParse({ outcome: 'too-long', length: trimmed.length })
    return { error: `That's a lot to parse — please keep it under ${MAX_TEXT_LENGTH} characters.` }
  }

  const nowIso = new Date().toISOString()

  try {
    const { object } = await generateObject({
      model: 'google/gemini-2.5-flash',
      schema: ExtractedEventSchema,
      system:
        'You extract event details from casual natural-language descriptions ' +
        'written by users of a New York City event planner. ' +
        `Current datetime is ${nowIso} (America/New_York). ` +
        'Extract only what the user explicitly says or clearly implies. ' +
        'If a field is unclear or missing, return null — do not guess.',
      prompt: trimmed,
      abortSignal: AbortSignal.timeout(15000),
    })

    const data: ParsedEventData = {
      title: object.title ?? undefined,
      date: object.date ?? undefined,
      venue_name: object.venue_name ?? undefined,
      street_address: object.street_address ?? undefined,
      neighborhood: object.neighborhood ?? undefined,
      description: object.description ?? undefined,
    }

    logTextParse({ outcome: 'raw-model-response', raw: object })

    const extracted = (['title', 'date', 'venue_name', 'description', 'street_address', 'neighborhood'] as const).filter(k => data[k])
    if (extracted.length === 0) {
      logTextParse({ outcome: 'empty-extraction', length: trimmed.length })
      return { error: 'We couldn\'t pull out any event details from that. Please fill in the fields below.' }
    }

    if (data.street_address) {
      const geo = await forwardGeocode(data.street_address)
      if (geo?.neighborhood) data.neighborhood = geo.neighborhood
    }

    logTextParse({ outcome: 'ok', length: trimmed.length, extracted })
    return { data }
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') {
      logTextParse({ outcome: 'timeout', length: trimmed.length })
      return { error: 'That took too long to parse. Please fill in the fields below.' }
    }
    logTextParse({ outcome: 'error', message: e instanceof Error ? e.message : 'unknown' })
    return { error: 'We couldn\'t parse that. Please fill in the fields below.' }
  }
}
