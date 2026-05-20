/**
 * Teardown script — removes all test data from Supabase.
 * Run before going to production or when test pollution is a concern.
 *
 * Run: npx tsx tests/e2e/teardown.ts
 *
 * Order matters:
 *  1. Delete test events (created_by is set null on user delete, so events survive)
 *  2. Delete test auth users (cascades → public.users, friendships, fof_allowlist, event_interests)
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://ikakeopprtfcvoyyxxkn.supabase.co'
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrYWtlb3BwcnRmY3ZveXl4eGtuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3OTE4NjY2OSwiZXhwIjoyMDk0NzYyNjY5fQ._fHGhdM93gBjVaLNE6h3Or2vLDhSASxVqrdHUrackjQ'

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const TEST_EMAILS = [
  'test_alice@eventplanner.test',
  'test_bob@eventplanner.test',
  'test_carol@eventplanner.test',
  'test_dave@eventplanner.test',
  'test_eve@eventplanner.test',
  'test_frank@eventplanner.test',
]

const TEST_EVENT_TITLES = [
  'Brooklyn Jazz Night',
  "Bob's House Show",
  "Carol's Comedy Set",
  'Manhattan Film Screening',
  "Dave's Birthday Bash",
  "Eve's Private Rooftop",
]

async function main() {
  console.log('--- Deleting test events ---')
  const { data: events, error: eventsReadError } = await admin
    .from('events')
    .select('id, title')
    .in('title', TEST_EVENT_TITLES)

  if (eventsReadError) throw new Error(eventsReadError.message)

  if (!events?.length) {
    console.log('  none found')
  } else {
    const { error } = await admin.from('events').delete().in('id', events.map(e => e.id))
    if (error) throw new Error(error.message)
    for (const e of events) console.log(`  deleted event: ${e.title}`)
  }

  console.log('\n--- Deleting test auth users ---')
  for (const email of TEST_EMAILS) {
    // Look up auth user by email
    const { data: { users }, error: listError } = await admin.auth.admin.listUsers()
    if (listError) throw new Error(listError.message)

    const authUser = users.find(u => u.email === email)
    if (!authUser) {
      console.log(`  not found: ${email}`)
      continue
    }

    const { error } = await admin.auth.admin.deleteUser(authUser.id)
    if (error) {
      console.warn(`  error deleting ${email}: ${error.message}`)
    } else {
      console.log(`  deleted: ${email}`)
    }
  }

  console.log('\n✓ Teardown complete')
}

main().catch(err => { console.error(err); process.exit(1) })
