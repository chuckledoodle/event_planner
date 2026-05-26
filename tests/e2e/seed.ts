/**
 * Seed script — creates deterministic test users + social graph in Supabase.
 * Safe to re-run: skips existing users, upserts everything else.
 *
 * Run: npx tsx tests/e2e/seed.ts
 *
 * Social graph:
 *   Alice ←→ Bob (accepted) | Bob allowlists Carol → Carol is Alice's FOF
 *   Alice ←→ Dave (accepted) | Dave has no allowlist entries
 *   Frank → Alice (pending)
 *   Eve — no connection to Alice
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://ikakeopprtfcvoyyxxkn.supabase.co'
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrYWtlb3BwcnRmY3ZveXl4eGtuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3OTE4NjY2OSwiZXhwIjoyMDk0NzYyNjY5fQ._fHGhdM93gBjVaLNE6h3Or2vLDhSASxVqrdHUrackjQ'

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const TEST_PASSWORD = 'Playwright!Test1'

const USERS = [
  { slug: 'alice', email: 'test_alice@eventplanner.test', name: 'Alice Test' },
  { slug: 'bob',   email: 'test_bob@eventplanner.test',   name: 'Bob Test' },
  { slug: 'carol', email: 'test_carol@eventplanner.test', name: 'Carol Test' },
  { slug: 'dave',  email: 'test_dave@eventplanner.test',  name: 'Dave Test' },
  { slug: 'eve',   email: 'test_eve@eventplanner.test',   name: 'Eve Test' },
  { slug: 'frank', email: 'test_frank@eventplanner.test', name: 'Frank Test' },
]

function future(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

async function getOrCreateUser(email: string, name: string): Promise<string> {
  // Check if user already exists in public.users
  const { data: existing } = await admin
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle()

  if (existing) {
    console.log(`  exists: ${email}`)
    return existing.id
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: name },
  })

  if (error) throw new Error(`createUser(${email}): ${error.message}`)
  console.log(`  created: ${email} → ${data.user.id}`)
  return data.user.id
}

async function main() {
  console.log('--- Creating users ---')
  const ids: Record<string, string> = {}
  for (const u of USERS) {
    ids[u.slug] = await getOrCreateUser(u.email, u.name)
  }

  console.log('\n--- Creating events ---')
  const events = [
    {
      key: 'jazz',
      title: 'Brooklyn Jazz Night',
      date: future(3),
      venue_name: 'Prospect Park Bandshell',
      borough: 'Brooklyn',
      neighborhood: 'Park Slope',
      source: 'nyc_gov',
      external_id: 'test-jazz-night-001',
      description: 'A free outdoor jazz concert.',
      created_by: null,
    },
    {
      key: 'house_show',
      title: "Bob's House Show",
      date: future(4),
      venue_name: '123 Fake St',
      borough: 'Manhattan',
      neighborhood: 'East Village',
      source: 'user_created',
      external_id: null,
      description: '',
      created_by: ids.bob,
    },
    {
      key: 'comedy',
      title: "Carol's Comedy Set",
      date: future(5),
      venue_name: 'The Laugh Factory',
      borough: 'Queens',
      neighborhood: 'Astoria',
      source: 'user_created',
      external_id: null,
      description: '',
      created_by: ids.carol,
    },
    {
      key: 'film',
      title: 'Manhattan Film Screening',
      date: future(6),
      venue_name: 'IFC Center',
      borough: 'Manhattan',
      neighborhood: 'West Village',
      source: 'nyc_gov',
      external_id: 'test-film-screening-001',
      description: 'Independent film showcase.',
      created_by: null,
    },
    {
      key: 'birthday',
      title: "Dave's Birthday Bash",
      date: future(7),
      venue_name: 'Dave HQ Brooklyn',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'user_created',
      external_id: null,
      description: '',
      created_by: ids.dave,
    },
    {
      key: 'eve_event',
      title: "Eve's Private Rooftop",
      date: future(2),
      venue_name: 'Eve Towers',
      borough: 'Staten Island',
      neighborhood: null,
      source: 'user_created',
      external_id: null,
      description: '',
      created_by: ids.eve,
    },
  ]

  const eventIds: Record<string, string> = {}
  for (const ev of events) {
    // Upsert by title to stay idempotent
    const { data: existing } = await admin
      .from('events')
      .select('id')
      .eq('title', ev.title)
      .maybeSingle()

    if (existing) {
      await admin.from('events').update({ date: ev.date, neighborhood: ev.neighborhood ?? null }).eq('id', existing.id)
      console.log(`  updated: ${ev.title}`)
      eventIds[ev.key] = existing.id
      continue
    }

    const { key, ...row } = ev
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await admin.from('events').insert(row as any).select('id').single()
    if (error) throw new Error(`insert event(${ev.title}): ${error.message}`)
    eventIds[key] = data.id
    console.log(`  created: ${ev.title} → ${data.id}`)
  }

  console.log('\n--- Creating friendships ---')
  const friendships = [
    { requester_id: ids.alice, addressee_id: ids.bob,   status: 'accepted' },
    { requester_id: ids.alice, addressee_id: ids.dave,  status: 'accepted' },
    { requester_id: ids.bob,   addressee_id: ids.carol, status: 'accepted' },
    { requester_id: ids.frank, addressee_id: ids.alice, status: 'pending' },
  ]
  for (const f of friendships) {
    const { data: existing } = await admin
      .from('friendships')
      .select('id')
      .eq('requester_id', f.requester_id)
      .eq('addressee_id', f.addressee_id)
      .maybeSingle()
    if (existing) {
      console.log(`  exists: ${f.requester_id.slice(0,6)}… → ${f.addressee_id.slice(0,6)}…`)
      continue
    }
    const { error } = await admin.from('friendships').insert(f)
    if (error) console.warn(`  friendship error: ${error.message}`)
    else console.log(`  created: ${f.requester_id.slice(0,6)}… → ${f.addressee_id.slice(0,6)}… (${f.status})`)
  }

  console.log('\n--- Creating FOF allowlist ---')
  // Bob grants Carol visibility to his network → Carol is Alice's FOF
  const { error: allowlistError } = await admin
    .from('fof_allowlist')
    .upsert({ granting_user_id: ids.bob, visible_user_id: ids.carol }, { ignoreDuplicates: true })
  if (allowlistError) console.warn(`  allowlist warning: ${allowlistError.message}`)
  else console.log(`  Bob allows Carol to be visible to his friends`)

  console.log('\n--- Creating event interests ---')
  const interests = [
    { user_id: ids.alice, event_id: eventIds.jazz,       status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.house_show, status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.jazz,       status: 'interested' },
    { user_id: ids.carol, event_id: eventIds.comedy,     status: 'going' },
    { user_id: ids.carol, event_id: eventIds.film,       status: 'interested' },
    { user_id: ids.dave,  event_id: eventIds.birthday,   status: 'interested' },
    { user_id: ids.eve,   event_id: eventIds.eve_event,  status: 'going' },
  ]
  for (const i of interests) {
    const { error } = await admin
      .from('event_interests')
      .upsert(i, { onConflict: 'user_id,event_id', ignoreDuplicates: true })
    if (error) console.warn(`  interest warning: ${error.message}`)
  }
  console.log(`  ${interests.length} interests upserted`)

  console.log('\n✓ Seed complete')
  console.log('\nTest credentials (all share same password):')
  console.log(`  Password: ${TEST_PASSWORD}`)
  for (const u of USERS) {
    console.log(`  ${u.slug.padEnd(6)}: ${u.email}`)
  }
}

main().catch(err => { console.error(err); process.exit(1) })
