/**
 * Seeds past event history for the main user account.
 * Creates past events across varied neighborhoods/venues and marks them 'going'.
 *
 * Run: npx tsx tests/e2e/seed-history.ts
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://ikakeopprtfcvoyyxxkn.supabase.co'
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrYWtlb3BwcnRmY3ZveXl4eGtuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3OTE4NjY2OSwiZXhwIjoyMDk0NzYyNjY5fQ._fHGhdM93gBjVaLNE6h3Or2vLDhSASxVqrdHUrackjQ'

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const ACCOUNT_EMAIL = 'cngerard1@gmail.com'

function past(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(19, 30, 0, 0)
  return d.toISOString()
}

const PAST_EVENTS = [
  // Greenwich Village / Village Vanguard — 3 visits → clear leader in both views
  { title: 'Jazz at the Village Vanguard',       date: past(12), venue_name: 'Village Vanguard',      neighborhood: 'Greenwich Village', borough: 'Manhattan', source: 'nyc_gov' },
  { title: 'Village Vanguard Late Set',           date: past(38), venue_name: 'Village Vanguard',      neighborhood: 'Greenwich Village', borough: 'Manhattan', source: 'nyc_gov' },
  { title: 'Jazz Jam at Village Vanguard',        date: past(71), venue_name: 'Village Vanguard',      neighborhood: 'Greenwich Village', borough: 'Manhattan', source: 'nyc_gov' },

  // SoHo — 2 visits
  { title: 'SoHo Gallery Opening',               date: past(18), venue_name: 'Fotografiska',          neighborhood: 'SoHo',              borough: 'Manhattan', source: 'nyc_gov' },
  { title: 'SoHo Art Walk',                      date: past(44), venue_name: '420 West Broadway',     neighborhood: 'SoHo',              borough: 'Manhattan', source: 'nyc_gov' },

  // Lower East Side — 2 visits
  { title: 'Comedy Night at Caveat',             date: past(22), venue_name: 'Caveat NYC',            neighborhood: 'Lower East Side',   borough: 'Manhattan', source: 'nyc_gov' },
  { title: 'Mercury Lounge Showcase',            date: past(55), venue_name: 'Mercury Lounge',        neighborhood: 'Lower East Side',   borough: 'Manhattan', source: 'nyc_gov' },

  // One-offs in various neighborhoods
  { title: 'Brooklyn Film Night',                date: past(29), venue_name: 'Nitehawk Cinema',       neighborhood: 'Williamsburg',      borough: 'Brooklyn',  source: 'nyc_gov' },
  { title: 'Greenpoint Makers Market',           date: past(50), venue_name: 'McCarren Park',         neighborhood: 'Greenpoint',        borough: 'Brooklyn',  source: 'nyc_gov' },
  { title: 'East Village Block Party',           date: past(33), venue_name: 'Tompkins Square Park',  neighborhood: 'East Village',      borough: 'Manhattan', source: 'nyc_gov' },
  { title: 'Concert at Symphony Space',          date: past(61), venue_name: 'Symphony Space',        neighborhood: 'Upper West Side',   borough: 'Manhattan', source: 'nyc_gov' },
  { title: 'Chelsea Gallery Hop',                date: past(9),  venue_name: 'Gagosian',              neighborhood: 'Chelsea',           borough: 'Manhattan', source: 'nyc_gov' },
]

async function main() {
  console.log(`Looking up user: ${ACCOUNT_EMAIL}`)
  const { data: userRow } = await admin
    .from('users')
    .select('id')
    .eq('email', ACCOUNT_EMAIL)
    .maybeSingle()

  if (!userRow) {
    console.error(`User ${ACCOUNT_EMAIL} not found. Make sure you're logged in and your profile exists.`)
    process.exit(1)
  }

  const userId = userRow.id
  console.log(`Found user: ${userId}\n`)

  console.log('--- Upserting past events ---')
  const eventIds: string[] = []

  for (const ev of PAST_EVENTS) {
    const { data: existing } = await admin
      .from('events')
      .select('id')
      .eq('title', ev.title)
      .maybeSingle()

    if (existing) {
      await admin.from('events').update({ date: ev.date }).eq('id', existing.id)
      console.log(`  updated: ${ev.title}`)
      eventIds.push(existing.id)
      continue
    }

    const { data, error } = await admin
      .from('events')
      .insert({ ...ev, external_id: null, description: '', created_by: null })
      .select('id')
      .single()

    if (error) throw new Error(`insert event(${ev.title}): ${error.message}`)
    console.log(`  created: ${ev.title} → ${data.id}`)
    eventIds.push(data.id)
  }

  console.log('\n--- Marking all as going ---')
  for (const eventId of eventIds) {
    const { error } = await admin
      .from('event_interests')
      .upsert({ user_id: userId, event_id: eventId, status: 'going' }, { onConflict: 'user_id,event_id' })
    if (error) console.warn(`  warning: ${error.message}`)
  }
  console.log(`  ${eventIds.length} interests upserted`)

  console.log('\n✓ History seed complete')
}

main().catch(err => { console.error(err); process.exit(1) })
