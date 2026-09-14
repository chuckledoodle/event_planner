// Sync curated Atlas recurring event series into public.events.
// Scheduled monthly by pg_cron; can also be invoked manually via
// `supabase functions invoke`. Query param ?test=true limits to the
// first 3 series for quick verification.
//
// For each active series in seed.json we upsert a lightweight `series`
// row keyed on slug (Atlas namespace only), generate occurrences from
// the cadence rules within a 90-day forward window, and upsert those
// occurrences into `events` on (source='atlas', external_id) so
// re-runs are idempotent.

import { createAdminClient } from '../_shared/supabase.ts'
import { forwardGeocode } from '../_shared/neighborhoods.ts'
import { classifyEvent } from '../_shared/event-categories.ts'
import type { EventInsert, EventSource, EventAdmissionType } from '../_shared/types.ts'
import seed from './seed.json' with { type: 'json' }
import {
  generateOccurrences,
  type AtlasSeries,
  type AtlasCadence,
  type AtlasSeason,
} from './generate-occurrences.ts'

const WINDOW_DAYS = 90
const TEST_LIMIT = 3

const ADMISSION_MAP: Record<AtlasSeries['admission'], EventAdmissionType> = {
  open: 'walk_in',
  reserve: 'reserve',
  ticket_paid: 'ticket_paid',
  pwyw: 'pwyw',
  door: 'door',
}

// ---------- human-readable cadence formatter ---------- //

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_PLURAL: Record<string, string> = {
  SU: 'Sundays', MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays',
  TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays',
}
const DAY_SINGULAR: Record<string, string> = {
  SU: 'Sunday', MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday',
  TH: 'Thursday', FR: 'Friday', SA: 'Saturday',
}
const NTH_LABEL: Record<string, string> = {
  '1': 'First', '2': 'Second', '3': 'Third', '4': 'Fourth', '-1': 'Last',
}

function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 && h < 24 ? 'pm' : 'am'
  const hr12 = h === 0 || h === 24 ? 12 : h > 12 ? h - 12 : h
  return m === 0 ? `${hr12}${suffix}` : `${hr12}:${String(m).padStart(2, '0')}${suffix}`
}

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${MONTH_ABBR[m - 1]} ${d}`
}

function formatCadence(cadence: AtlasCadence, season: AtlasSeason): string {
  const parts: string[] = []
  const { freq, byday, time_start, time_end } = cadence

  if (freq === 'weekly' && byday?.length) {
    parts.push(`Weekly, ${byday.map(d => DAY_PLURAL[d] ?? d).join(' & ')}`)
  } else if (freq === 'biweekly' && byday?.length) {
    parts.push(`Every other ${byday.map(d => DAY_SINGULAR[d] ?? d).join(' & ')}`)
  } else if (freq === 'monthly' && byday?.length) {
    const labels = byday.map(token => {
      const parsed = token.match(/^(-?\d+)(SU|MO|TU|WE|TH|FR|SA)$/)
      if (!parsed) return token
      const [, nth, dc] = parsed
      return `${NTH_LABEL[nth] ?? nth} ${DAY_SINGULAR[dc]}`
    })
    parts.push(`${labels.join(' & ')} monthly`)
  } else if (freq === 'daily') {
    parts.push('Daily')
  }

  if (time_start && time_end) {
    parts.push(`${formatTime12(time_start)}–${formatTime12(time_end)}`)
  }

  if (season?.start && season?.end) {
    parts.push(`${formatShortDate(season.start)} – ${formatShortDate(season.end)}`)
  }

  if (season?.hiatus?.start && season?.hiatus?.end) {
    parts.push(`(paused ${formatShortDate(season.hiatus.start)} – ${formatShortDate(season.hiatus.end)})`)
  }

  return parts.join(', ')
}

// ---------- HTTP handler ---------- //

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const test = url.searchParams.get('test') === 'true'
  const supabase = createAdminClient()

  const windowStart = new Date()
  const windowEnd = new Date(windowStart)
  windowEnd.setDate(windowEnd.getDate() + WINDOW_DAYS)

  const seriesList = (seed as { series: AtlasSeries[] }).series
  const target = test ? seriesList.slice(0, TEST_LIMIT) : seriesList

  const stats = {
    series_upserted: 0,
    series_skipped: { non_generatable: 0, inactive: 0, geocode_failed: 0 },
    events_synced: 0,
    events_removed_unplaceable: 0,
    geocode_failures: [] as { slug: string; address: string }[],
  }

  const eventRows: EventInsert[] = []

  for (const s of target) {
    if (s.status !== 'active') {
      stats.series_skipped.inactive++
      continue
    }
    if (s.cadence.freq === 'production_run' || s.cadence.freq === 'listing_driven') {
      stats.series_skipped.non_generatable++
      continue
    }

    const geo = await forwardGeocode(s.venue.address, s.venue.borough)
    if (!geo) {
      stats.series_skipped.geocode_failed++
      stats.geocode_failures.push({ slug: s.id, address: s.venue.address })
      // A series we can't place must not keep showing wherever an earlier
      // run put it (Bryant Park sat in North Dakota until 2026-09-14). Drop
      // its upcoming rows -- RSVPs on them cascade -- and leave past rows
      // as history. The slug is in the response so the seed gets fixed.
      const { count } = await supabase
        .from('events')
        .delete({ count: 'exact' })
        .eq('source', 'atlas')
        .like('external_id', `${s.id}:%`)
        .gte('date', windowStart.toISOString())
      stats.events_removed_unplaceable += count ?? 0
      continue
    }

    const { data: seriesRow, error: seriesErr } = await supabase
      .from('series')
      .upsert(
        {
          slug: s.id,
          name: s.name,
          description: s.blurb_facts ?? null,
          cadence: formatCadence(s.cadence, s.season),
          venue_name: s.venue.name,
          cover_image_url: null,
          created_by: null,
        },
        { onConflict: 'slug' },
      )
      .select('id')
      .single()

    if (seriesErr || !seriesRow) {
      return new Response(
        JSON.stringify({ error: `series upsert failed for ${s.id}: ${seriesErr?.message ?? 'no row returned'}` }),
        { status: 500, headers: { 'content-type': 'application/json' } },
      )
    }

    const occurrences = generateOccurrences(s, windowStart, windowEnd)
    stats.series_upserted++

    for (const occ of occurrences) {
      eventRows.push({
        title: s.name,
        description: s.blurb_facts ?? null,
        date: occ.startsAt,
        venue_name: s.venue.name,
        borough: s.venue.borough,
        cover_image_url: null,
        external_url: s.url ?? null,
        external_id: `${s.id}:${occ.nyDate}`,
        source: 'atlas' as EventSource,
        latitude: geo.lat,
        longitude: geo.lng,
        neighborhood: geo.neighborhood,
        street_address: s.venue.address,
        admission_type: ADMISSION_MAP[s.admission] ?? null,
        visibility: 'public',
        series_id: seriesRow.id,
        category: classifyEvent({ title: s.name, venueName: s.venue.name, source: 'atlas' }),
      })
    }
  }

  if (eventRows.length > 0) {
    const { data, error } = await supabase
      .from('events')
      .upsert(eventRows, { onConflict: 'source,external_id' })
      .select('id')

    if (error) {
      return new Response(
        JSON.stringify({ error: error.message, ...stats }),
        { status: 500, headers: { 'content-type': 'application/json' } },
      )
    }
    stats.events_synced = data?.length ?? 0
  }

  return new Response(JSON.stringify(stats), {
    headers: { 'content-type': 'application/json' },
  })
})
