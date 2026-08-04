// Natural-language event extraction. User describes an event in free text;
// Gemini 2.5 Flash (via Vercel AI Gateway) returns structured fields.
// Server-side so AI_GATEWAY_API_KEY never ships to mobile.

import { generateObject } from 'npm:ai@6'
import { z } from 'npm:zod@4'
import { forwardGeocode } from '../_shared/neighborhoods.ts'
import type { ParsedEventData } from '../_shared/parse-event-html.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_TEXT_LENGTH = 2000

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

function log(payload: Record<string, unknown>) {
  console.log('[event-text-parse]', JSON.stringify(payload))
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let text: string
  try {
    const body = await req.json()
    text = String(body.text ?? '').trim()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  if (text.length < 5) {
    log({ outcome: 'too-short', length: text.length })
    return json({ error: 'Please describe the event in a bit more detail.' })
  }
  if (text.length > MAX_TEXT_LENGTH) {
    log({ outcome: 'too-long', length: text.length })
    return json({ error: `That's a lot to parse — please keep it under ${MAX_TEXT_LENGTH} characters.` })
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
      prompt: text,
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

    const extracted = (['title', 'date', 'venue_name', 'description', 'street_address', 'neighborhood'] as const).filter((k) => data[k])
    if (extracted.length === 0) {
      log({ outcome: 'empty-extraction', length: text.length })
      return json({ error: "We couldn't pull out any event details from that. Please fill in the fields below." })
    }

    if (data.street_address) {
      const geo = await forwardGeocode(data.street_address)
      if (geo?.neighborhood) data.neighborhood = geo.neighborhood
    }

    log({ outcome: 'ok', length: text.length, extracted })
    return json({ data })
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') {
      log({ outcome: 'timeout', length: text.length })
      return json({ error: 'That took too long to parse. Please fill in the fields below.' })
    }
    log({ outcome: 'error', message: e instanceof Error ? e.message : 'unknown' })
    return json({ error: "We couldn't parse that. Please fill in the fields below." })
  }
})
