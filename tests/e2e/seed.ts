/**
 * Seed script — creates deterministic test users + social graph in Supabase.
 * Safe to re-run: skips existing users, upserts everything else.
 *
 * Run: npx tsx tests/e2e/seed.ts
 *
 * Social graph (all users default is_bridge=true, so friends bridge FOFs):
 *   Direct friends of Alice: Bob, Dave, Greg, Hana
 *   FOFs of Alice: Carol (via Bob), Ivy (via Bob), Jack (via Dave), Kate (via Greg), Mia (via Hana)
 *   Cross-links among direct friends: Bob↔Dave, Greg↔Hana
 *   Pending inbound: Frank → Alice
 *   Isolated: Eve
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://ikakeopprtfcvoyyxxkn.supabase.co'
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrYWtlb3BwcnRmY3ZveXl4eGtuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3OTE4NjY2OSwiZXhwIjoyMDk0NzYyNjY5fQ._fHGhdM93gBjVaLNE6h3Or2vLDhSASxVqrdHUrackjQ'

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const TEST_PASSWORD = 'Playwright!Test1'

// hasPhoto=false intentionally on Eve, Frank, Mia so the friend-pin map has
// a visible mix of photo avatars + initial fallbacks.
// bio intentionally mixed (some present, some null) so friend-detail sheet
// renders both branches.
const USERS = [
  { slug: 'alice', email: 'test_alice@eventplanner.test', name: 'Alice Test', hasPhoto: true,  bio: 'NYC event enthusiast. Rooftops, warehouses, and everything in between.' },
  { slug: 'bob',   email: 'test_bob@eventplanner.test',   name: 'Bob Test',   hasPhoto: true,  bio: 'Music, film, and a lot of coffee.' },
  { slug: 'carol', email: 'test_carol@eventplanner.test', name: 'Carol Test', hasPhoto: true,  bio: 'Yoga teacher in Fort Greene. Sunrise runs, sunset dinners.' },
  { slug: 'dave',  email: 'test_dave@eventplanner.test',  name: 'Dave Test',  hasPhoto: true,  bio: null },
  { slug: 'eve',   email: 'test_eve@eventplanner.test',   name: 'Eve Test',   hasPhoto: false, bio: null },
  { slug: 'frank', email: 'test_frank@eventplanner.test', name: 'Frank Test', hasPhoto: false, bio: 'New to NYC — looking for my people.' },
  { slug: 'greg',  email: 'test_greg@eventplanner.test',  name: 'Greg Test',  hasPhoto: true,  bio: 'Book club regular. Occasionally caught at a comedy show.' },
  { slug: 'hana',  email: 'test_hana@eventplanner.test',  name: 'Hana Test',  hasPhoto: true,  bio: null },
  { slug: 'ivy',   email: 'test_ivy@eventplanner.test',   name: 'Ivy Test',   hasPhoto: true,  bio: 'Painter. Studio in Bushwick. Say hi if you\'re around.' },
  { slug: 'jack',  email: 'test_jack@eventplanner.test',  name: 'Jack Test',  hasPhoto: true,  bio: null },
  { slug: 'kate',  email: 'test_kate@eventplanner.test',  name: 'Kate Test',  hasPhoto: true,  bio: 'Runs long distances slowly. Loves park hangs.' },
  { slug: 'mia',   email: 'test_mia@eventplanner.test',   name: 'Mia Test',   hasPhoto: false, bio: null },
  { slug: 'nora',  email: 'test_nora@eventplanner.test',  name: 'Nora Test',  hasPhoto: true,  bio: null },
  { slug: 'owen',  email: 'test_owen@eventplanner.test',  name: 'Owen Test',  hasPhoto: true,  bio: 'Dad, brewer, occasional trivia champion.' },
]

function photoUrlFor(slug: string): string {
  // Deterministic photo per user via i.pravatar.cc
  return `https://i.pravatar.cc/150?u=eventplanner-${slug}`
}

function future(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

// Approximate lat/lng for seeded neighborhoods — good enough for pinning.
// Real user-created events get precise coords from the create-event form's
// Mapbox geocoder; these are here so seeded activity is visible on the map.
const NEIGHBORHOOD_COORDS: Record<string, [number, number]> = {
  'Park Slope':           [40.6708, -73.9781],
  'Williamsburg':         [40.7081, -73.9571],
  'East Village':         [40.7264, -73.9818],
  'Bushwick':             [40.6935, -73.9214],
  'Bedford-Stuyvesant':   [40.6872, -73.9418],
  'Astoria':              [40.7644, -73.9235],
  'West Village':         [40.7358, -74.0036],
  'SoHo':                 [40.7233, -74.0030],
  'Carroll Gardens':      [40.6796, -73.9989],
  'Prospect Heights':     [40.6773, -73.9682],
  'Fort Greene':          [40.6893, -73.9738],
  'Harlem':               [40.8116, -73.9465],
  'Midtown':              [40.7549, -73.9840],
  'Chelsea':              [40.7465, -74.0014],
  'DUMBO':                [40.7033, -73.9884],
  'Upper East Side':      [40.7736, -73.9566],
  'Greenwich Village':    [40.7336, -74.0027],
  'Upper West Side':      [40.7870, -73.9754],
  'Financial District':   [40.7075, -74.0113],
  'Chinatown':            [40.7158, -73.9970],
  'Long Island City':     [40.7447, -73.9485],
  'Tribeca':              [40.7195, -74.0089],
  'Greenpoint':           [40.7304, -73.9509],
  'Lower East Side':      [40.7175, -73.9863],
}

// Deterministic jitter so multiple events in the same neighborhood don't overlap
function jitterFor(key: string): [number, number] {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0
  const rand = (n: number) => (((hash >> (n * 3)) & 0xff) - 128) / 128 // -1..1
  return [rand(0) * 0.006, rand(1) * 0.006] // ~600m
}

function coordsFor(neighborhood: string | null, key: string): { lat: number | null; lng: number | null } {
  if (!neighborhood) return { lat: null, lng: null }
  const base = NEIGHBORHOOD_COORDS[neighborhood]
  if (!base) return { lat: null, lng: null }
  const [dLat, dLng] = jitterFor(key)
  return { lat: base[0] + dLat, lng: base[1] + dLng }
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

  // Sync profile_photo_url and bio on the public.users row for each seed user.
  // Users flagged hasPhoto=false get their url cleared so re-runs of the seed
  // can toggle a user off photos and see it reflected. Bio nulls out for
  // users with bio: null so switching a bio off is also reflected on re-run.
  for (const u of USERS) {
    const photo = u.hasPhoto ? photoUrlFor(u.slug) : null
    await admin
      .from('users')
      .update({ profile_photo_url: photo, bio: u.bio })
      .eq('id', ids[u.slug])
  }

  console.log('\n--- Creating series ---')
  const seriesRows = [
    {
      key: 'sunset',
      name: 'Sunset Sessions',
      cadence: 'Every Friday evening',
      venue_name: 'Kent Ave Rooftop',
      created_by: ids.bob,
    },
  ]
  const seriesIds: Record<string, string> = {}
  for (const s of seriesRows) {
    const { data: existing } = await admin
      .from('series')
      .select('id')
      .eq('name', s.name)
      .maybeSingle()
    if (existing) {
      seriesIds[s.key] = existing.id
      console.log(`  exists: ${s.name}`)
      continue
    }
    const { key, ...row } = s
    const { data, error } = await admin.from('series').insert(row).select('id').single()
    if (error) throw new Error(`insert series(${s.name}): ${error.message}`)
    seriesIds[key] = data.id
    console.log(`  created: ${s.name} → ${data.id}`)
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
      series_id: null,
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
      series_id: null,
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
      series_id: null,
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
      series_id: null,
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
      series_id: null,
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
      series_id: null,
    },
    {
      key: 'clash_party',
      title: "Bob's Backyard Cookout",
      date: future(8),
      venue_name: 'Bob HQ',
      borough: 'Brooklyn',
      neighborhood: 'Bedford-Stuyvesant',
      source: 'user_created',
      external_id: null,
      description: "Two of Alice's friends RSVP'd — friend avatars stack.",
      created_by: ids.bob,
      series_id: null,
    },
    {
      key: 'series_ep1',
      title: 'Sunset Sessions — Rooftop Edition',
      date: future(10),
      venue_name: 'Kent Ave Rooftop',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'user_created',
      external_id: null,
      description: 'Recurring Friday series — episode linked to a series row.',
      created_by: ids.bob,
      series_id: seriesIds.sunset,
    },
    {
      key: 'later_gala',
      title: "Bob's Warehouse Gala",
      date: future(20),
      venue_name: 'Bushwick Warehouse',
      borough: 'Brooklyn',
      neighborhood: 'Bushwick',
      source: 'user_created',
      external_id: null,
      description: 'Falls into the "Later" section (20+ days out).',
      created_by: ids.bob,
      series_id: null,
    },
    {
      key: 'past_night',
      title: 'Old Warehouse Rave',
      date: future(-10),
      venue_name: 'The Wick',
      borough: 'Brooklyn',
      neighborhood: 'Bushwick',
      source: 'user_created',
      external_id: null,
      description: 'Past event — populates History for Alice.',
      created_by: ids.bob,
      series_id: null,
    },
    // --- Williamsburg clash cluster: 3 events, same neighborhood, same day ---
    {
      key: 'wburg_diner',
      title: 'Diner Pop-Up: Chef Series',
      date: future(4),
      venue_name: 'Marlow & Sons',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'user_created',
      external_id: null,
      description: 'Same-day, same-neighborhood clash #1.',
      created_by: ids.greg,
      series_id: null,
    },
    {
      key: 'wburg_book',
      title: 'Book Launch: East River Poems',
      date: future(4),
      venue_name: 'Books Are Magic',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'user_created',
      external_id: null,
      description: 'Same-day, same-neighborhood clash #2.',
      created_by: ids.hana,
      series_id: null,
    },
    {
      key: 'wburg_dj',
      title: 'Warehouse DJ Set: Late Nite',
      date: future(4),
      venue_name: 'Elsewhere',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'ticketmaster',
      external_id: 'test-tm-wburg-dj-001',
      description: 'Same-day, same-neighborhood clash #3 (ticketmaster).',
      created_by: null,
      series_id: null,
    },
    // --- FOF-created events (visible to Alice via the Friends filter) ---
    {
      key: 'soho_gallery',
      title: 'SoHo Gallery Open Studios',
      date: future(6),
      venue_name: 'Prince St Loft',
      borough: 'Manhattan',
      neighborhood: 'SoHo',
      source: 'user_created',
      external_id: null,
      description: "FOF-created (Ivy, via Bob).",
      created_by: ids.ivy,
      series_id: null,
    },
    {
      key: 'carroll_dinner',
      title: 'Supper Club: Carroll Gardens',
      date: future(2),
      venue_name: 'Buttermilk Channel',
      borough: 'Brooklyn',
      neighborhood: 'Carroll Gardens',
      source: 'user_created',
      external_id: null,
      description: "FOF-created (Kate, via Greg).",
      created_by: ids.kate,
      series_id: null,
    },
    // --- More external-source variety ---
    {
      key: 'harlem_jazz',
      title: 'Harlem Late-Night Jazz Jam',
      date: future(3),
      venue_name: 'Minton\'s Playhouse',
      borough: 'Manhattan',
      neighborhood: 'Harlem',
      source: 'nyc_gov',
      external_id: 'test-harlem-jazz-001',
      description: 'City-run jazz jam.',
      created_by: null,
      series_id: null,
    },
    {
      key: 'broadway_show',
      title: 'Broadway Revival: Midtown Musical',
      date: future(9),
      venue_name: 'Majestic Theatre',
      borough: 'Manhattan',
      neighborhood: 'Midtown',
      source: 'ticketmaster',
      external_id: 'test-tm-broadway-001',
      description: 'Ticketmaster show, next week.',
      created_by: null,
      series_id: null,
    },
    {
      key: 'astoria_food',
      title: 'Astoria Food Fest',
      date: future(5),
      venue_name: 'Astoria Park',
      borough: 'Queens',
      neighborhood: 'Astoria',
      source: 'nyc_gov',
      external_id: 'test-astoria-food-001',
      description: 'Weekend food festival.',
      created_by: null,
      series_id: null,
    },
    // --- Far-future Later event, high interest ---
    {
      key: 'prospect_fest',
      title: 'Prospect Heights Summer Festival',
      date: future(35),
      venue_name: 'Grand Army Plaza',
      borough: 'Brooklyn',
      neighborhood: 'Prospect Heights',
      source: 'ticketmaster',
      external_id: 'test-tm-prospect-fest-001',
      description: 'Far-future — Later section, many RSVPs.',
      created_by: null,
      series_id: null,
    },
    // --- More past events for a fuller History page ---
    {
      key: 'past_book_club',
      title: 'Fort Greene Book Club',
      date: future(-5),
      venue_name: 'Greenlight Bookstore',
      borough: 'Brooklyn',
      neighborhood: 'Fort Greene',
      source: 'user_created',
      external_id: null,
      description: 'Past event — Alice attended.',
      created_by: ids.greg,
      series_id: null,
    },
    {
      key: 'past_gallery',
      title: 'LES Gallery Crawl',
      date: future(-20),
      venue_name: 'Orchard Street',
      borough: 'Manhattan',
      neighborhood: 'Lower East Side',
      source: 'nyc_gov',
      external_id: 'test-les-gallery-past-001',
      description: 'Older past event.',
      created_by: null,
      series_id: null,
    },
    // Extra past events so non-friend profiles have data to aggregate
    {
      key: 'past_soho_show',
      title: 'SoHo Late Show',
      date: future(-30),
      venue_name: 'Fotografiska',
      borough: 'Manhattan',
      neighborhood: 'SoHo',
      source: 'nyc_gov',
      external_id: 'test-soho-late-past-001',
      description: 'Older past event.',
      created_by: null,
      series_id: null,
    },
    {
      key: 'past_wburg_karaoke',
      title: 'Karaoke Night',
      date: future(-40),
      venue_name: 'The Bar',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'user_created',
      external_id: null,
      description: 'Older past event.',
      created_by: ids.bob,
      series_id: null,
    },
    {
      key: 'past_bushwick_rave',
      title: 'Old Bushwick Rave',
      date: future(-50),
      venue_name: 'The Wick',
      borough: 'Brooklyn',
      neighborhood: 'Bushwick',
      source: 'user_created',
      external_id: null,
      description: 'Older past event (same venue as past_night).',
      created_by: ids.bob,
      series_id: null,
    },
    // --- Interested-only clusters (paint BLUE on the friends map) ---
    // This week — spread across GeoJSON-covered neighborhoods.
    {
      key: 'midtown_exhibit',
      title: 'MoMA Late-Night Exhibit',
      date: future(3),
      venue_name: 'MoMA',
      borough: 'Manhattan',
      neighborhood: 'Midtown',
      source: 'nyc_gov',
      external_id: 'test-midtown-exhibit-001',
      description: 'Interested-only cluster (this week).',
      created_by: null,
      series_id: null,
    },
    {
      key: 'chelsea_gallery',
      title: 'Chelsea Gallery Walk',
      date: future(3),
      venue_name: 'W 25th St',
      borough: 'Manhattan',
      neighborhood: 'Chelsea',
      source: 'nyc_gov',
      external_id: 'test-chelsea-gallery-001',
      description: 'Interested-only cluster (this week).',
      created_by: null,
      series_id: null,
    },
    {
      key: 'dumbo_walk',
      title: 'DUMBO Waterfront Walk',
      date: future(4),
      venue_name: 'Brooklyn Bridge Park',
      borough: 'Brooklyn',
      neighborhood: 'DUMBO',
      source: 'user_created',
      external_id: null,
      description: 'Interested-only cluster (this week).',
      created_by: ids.greg,
      series_id: null,
    },
    {
      key: 'ues_gallery',
      title: 'Upper East Side Gallery Preview',
      date: future(5),
      venue_name: 'Madison Ave',
      borough: 'Manhattan',
      neighborhood: 'Upper East Side',
      source: 'nyc_gov',
      external_id: 'test-ues-gallery-001',
      description: 'Interested-only cluster (this week).',
      created_by: null,
      series_id: null,
    },
    // Next week — so sliding the time slider still finds blues
    {
      key: 'chinatown_food',
      title: 'Chinatown Night Market',
      date: future(12),
      venue_name: 'Mott St',
      borough: 'Manhattan',
      neighborhood: 'Chinatown',
      source: 'nyc_gov',
      external_id: 'test-chinatown-food-001',
      description: 'Interested-only cluster (next week).',
      created_by: null,
      series_id: null,
    },
    {
      key: 'lic_market',
      title: 'LIC Waterfront Makers Market',
      date: future(13),
      venue_name: 'Gantry Plaza',
      borough: 'Queens',
      neighborhood: 'Long Island City',
      source: 'nyc_gov',
      external_id: 'test-lic-market-001',
      description: 'Interested-only cluster (next week).',
      created_by: null,
      series_id: null,
    },
    // Week after next — so distant slider positions still show something
    {
      key: 'tribeca_film',
      title: 'Tribeca Film Preview',
      date: future(19),
      venue_name: 'BMCC Tribeca PAC',
      borough: 'Manhattan',
      neighborhood: 'Tribeca',
      source: 'ticketmaster',
      external_id: 'test-tm-tribeca-001',
      description: 'Interested-only cluster (2 weeks out).',
      created_by: null,
      series_id: null,
    },
    {
      key: 'greenpoint_pop',
      title: 'Greenpoint Zine Fair',
      date: future(20),
      venue_name: 'McCarren Park',
      borough: 'Brooklyn',
      neighborhood: 'Greenpoint',
      source: 'user_created',
      external_id: null,
      description: 'Interested-only cluster (2 weeks out).',
      created_by: ids.hana,
      series_id: null,
    },
    // --- FoF-only activity in neighborhoods no direct friend touches ---
    // Toggling "Friends only" ON hides these; OFF re-adds them to the map.
    {
      key: 'gv_open_mic',
      title: 'Greenwich Village Open Mic',
      date: future(2),
      venue_name: 'Cafe Wha?',
      borough: 'Manhattan',
      neighborhood: 'Greenwich Village',
      source: 'user_created',
      external_id: null,
      description: 'FoF-only cluster (this week).',
      created_by: ids.ivy,
      series_id: null,
    },
    {
      key: 'uws_hall',
      title: 'Upper West Side Chamber Recital',
      date: future(3),
      venue_name: 'Merkin Hall',
      borough: 'Manhattan',
      neighborhood: 'Upper West Side',
      source: 'nyc_gov',
      external_id: 'test-uws-hall-001',
      description: 'FoF-only cluster (this week).',
      created_by: null,
      series_id: null,
    },
    // Anchor event this week: 6 direct friends attending, mixed statuses.
    // Demonstrates stacked cluster (3 avatars + "+3" badge) on the pin.
    {
      key: 'anchor_bash',
      title: 'Rooftop Farewell Bash',
      date: future(3),
      venue_name: 'Marlow & Sons Rooftop',
      borough: 'Brooklyn',
      neighborhood: 'Williamsburg',
      source: 'user_created',
      external_id: null,
      description: 'Big anchor event — 6 direct friends attending, mixed going/interested.',
      created_by: ids.bob,
      series_id: null,
    },
    // Solo RSVPs for Alice — no friend attending. These exercise the my-only
    // events pipeline so pins appear on Alice's map for events she cares about
    // even before any friends have RSVPed.
    {
      key: 'solo_yoga',
      title: 'Rooftop Yoga at Sunrise',
      date: future(2),
      venue_name: 'Astoria Park Rooftop',
      borough: 'Queens',
      neighborhood: 'Astoria',
      source: 'user_created',
      external_id: null,
      description: 'Solo RSVP — Alice interested, no friend attending.',
      created_by: ids.bob,
      series_id: null,
    },
    {
      key: 'solo_farmers_market',
      title: 'Grand Army Plaza Farmers Market',
      date: future(4),
      venue_name: 'Grand Army Plaza',
      borough: 'Brooklyn',
      neighborhood: 'Park Slope',
      source: 'nyc_gov',
      external_id: 'test-solo-farmers-market-001',
      description: 'Solo RSVP — Alice going, no friend attending.',
      created_by: null,
      series_id: null,
    },
    {
      key: 'solo_book_talk',
      title: 'Author Reading: Late Night Poets',
      date: future(5),
      venue_name: 'Three Lives & Company',
      borough: 'Manhattan',
      neighborhood: 'West Village',
      source: 'user_created',
      external_id: null,
      description: 'Solo RSVP — Alice going, no friend attending.',
      created_by: ids.greg,
      series_id: null,
    },
    // FoF-only event where only Mia (photoless) RSVPs — demonstrates the
    // initial-fallback path on the friend-pin cluster.
    {
      key: 'mia_solo',
      title: 'SoHo Neighborhood Wander',
      date: future(2),
      venue_name: 'Elizabeth St Garden',
      borough: 'Manhattan',
      neighborhood: 'SoHo',
      source: 'user_created',
      external_id: null,
      description: 'FoF-only cluster with a single photoless friend.',
      created_by: ids.mia,
      series_id: null,
    },
    {
      key: 'fidi_rooftop',
      title: 'FiDi Rooftop Cocktails',
      date: future(4),
      venue_name: '70 Pine Rooftop',
      borough: 'Manhattan',
      neighborhood: 'Financial District',
      source: 'user_created',
      external_id: null,
      description: 'FoF-only cluster (this week).',
      created_by: ids.jack,
      series_id: null,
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

    const { lat, lng } = coordsFor(ev.neighborhood, ev.key)
    // Seeded events don't come with real API permalinks; point non-user rows at
    // a search on their source's site so the "↗" link lands on something
    // related to the specific event, not just the source's home page.
    const q = encodeURIComponent(ev.title)
    const externalUrl =
      ev.source === 'ticketmaster' ? `https://www.ticketmaster.com/search?q=${q}` :
      ev.source === 'nyc_gov'      ? `https://www.nycgovparks.org/search/?q=${q}` :
      null

    if (existing) {
      await admin
        .from('events')
        .update({
          date: ev.date,
          neighborhood: ev.neighborhood ?? null,
          series_id: ev.series_id ?? null,
          latitude: lat,
          longitude: lng,
          external_url: externalUrl,
        })
        .eq('id', existing.id)
      console.log(`  updated: ${ev.title}`)
      eventIds[ev.key] = existing.id
      continue
    }

    const { key, ...row } = ev
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await admin.from('events').insert({ ...row, latitude: lat, longitude: lng, external_url: externalUrl } as any).select('id').single()
    if (error) throw new Error(`insert event(${ev.title}): ${error.message}`)
    eventIds[key] = data.id
    console.log(`  created: ${ev.title} → ${data.id}`)
  }

  console.log('\n--- Creating friendships ---')
  const friendships = [
    // Alice's direct friends
    { requester_id: ids.alice, addressee_id: ids.bob,   status: 'accepted' },
    { requester_id: ids.alice, addressee_id: ids.dave,  status: 'accepted' },
    { requester_id: ids.alice, addressee_id: ids.greg,  status: 'accepted' },
    { requester_id: ids.alice, addressee_id: ids.hana,  status: 'accepted' },
    // Cross-links (friends of Alice know each other)
    { requester_id: ids.bob,   addressee_id: ids.dave,  status: 'accepted' },
    { requester_id: ids.greg,  addressee_id: ids.hana,  status: 'accepted' },
    // FOF pathways for Alice
    { requester_id: ids.bob,   addressee_id: ids.carol, status: 'accepted' }, // Carol via Bob
    { requester_id: ids.bob,   addressee_id: ids.ivy,   status: 'accepted' }, // Ivy via Bob
    { requester_id: ids.dave,  addressee_id: ids.jack,  status: 'accepted' }, // Jack via Dave
    { requester_id: ids.greg,  addressee_id: ids.kate,  status: 'accepted' }, // Kate via Greg
    { requester_id: ids.hana,  addressee_id: ids.mia,   status: 'accepted' }, // Mia via Hana
    // Two more direct friends so the "6 friends at one event" anchor is possible
    { requester_id: ids.alice, addressee_id: ids.nora,  status: 'accepted' },
    { requester_id: ids.alice, addressee_id: ids.owen,  status: 'accepted' },
    // Inbound pending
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

  console.log('\n--- Creating event interests ---')
  const interests = [
    // Original small graph
    { user_id: ids.alice, event_id: eventIds.jazz,        status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.house_show,  status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.jazz,        status: 'interested' },
    { user_id: ids.carol, event_id: eventIds.comedy,      status: 'going' },
    { user_id: ids.carol, event_id: eventIds.film,        status: 'interested' },
    { user_id: ids.dave,  event_id: eventIds.birthday,    status: 'interested' },
    { user_id: ids.eve,   event_id: eventIds.eve_event,   status: 'going' },
    // Cookout: 2 of Alice's direct friends stack (Bob going, Dave interested)
    { user_id: ids.bob,   event_id: eventIds.clash_party, status: 'going' },
    { user_id: ids.dave,  event_id: eventIds.clash_party, status: 'interested' },
    // Past events Alice attended → History page
    { user_id: ids.alice, event_id: eventIds.past_night,  status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.past_night,  status: 'going' },
    { user_id: ids.alice, event_id: eventIds.past_book_club, status: 'going' },
    { user_id: ids.greg,  event_id: eventIds.past_book_club, status: 'going' },
    { user_id: ids.hana,  event_id: eventIds.past_book_club, status: 'interested' },
    { user_id: ids.alice, event_id: eventIds.past_gallery,   status: 'interested' },
    // Williamsburg clash cluster — mixed statuses across many friends
    { user_id: ids.bob,   event_id: eventIds.wburg_diner, status: 'going' },
    { user_id: ids.dave,  event_id: eventIds.wburg_diner, status: 'going' },
    { user_id: ids.hana,  event_id: eventIds.wburg_diner, status: 'interested' },
    { user_id: ids.alice, event_id: eventIds.wburg_book,  status: 'interested' },
    { user_id: ids.bob,   event_id: eventIds.wburg_book,  status: 'going' },
    { user_id: ids.greg,  event_id: eventIds.wburg_book,  status: 'interested' },
    { user_id: ids.alice, event_id: eventIds.wburg_dj,    status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.wburg_dj,    status: 'going' },
    { user_id: ids.dave,  event_id: eventIds.wburg_dj,    status: 'interested' },
    { user_id: ids.hana,  event_id: eventIds.wburg_dj,    status: 'going' },
    // FOF-created events: bridge friend RSVPs so it surfaces cleanly
    { user_id: ids.bob,   event_id: eventIds.soho_gallery,   status: 'going' },       // Bob (bridges Ivy)
    { user_id: ids.hana,  event_id: eventIds.soho_gallery,   status: 'interested' },
    { user_id: ids.greg,  event_id: eventIds.carroll_dinner, status: 'going' },       // Greg (bridges Kate)
    { user_id: ids.dave,  event_id: eventIds.carroll_dinner, status: 'interested' },
    // External-source events with layered friend activity
    { user_id: ids.bob,   event_id: eventIds.harlem_jazz,    status: 'going' },
    { user_id: ids.greg,  event_id: eventIds.harlem_jazz,    status: 'interested' },
    { user_id: ids.hana,  event_id: eventIds.harlem_jazz,    status: 'going' },
    { user_id: ids.alice, event_id: eventIds.broadway_show,  status: 'interested' },
    { user_id: ids.greg,  event_id: eventIds.broadway_show,  status: 'going' },
    { user_id: ids.hana,  event_id: eventIds.broadway_show,  status: 'going' },
    { user_id: ids.dave,  event_id: eventIds.astoria_food,   status: 'going' },
    { user_id: ids.carol, event_id: eventIds.astoria_food,   status: 'going' },
    // Far-future Later event — big RSVP list
    { user_id: ids.alice, event_id: eventIds.prospect_fest,  status: 'interested' },
    { user_id: ids.bob,   event_id: eventIds.prospect_fest,  status: 'going' },
    { user_id: ids.dave,  event_id: eventIds.prospect_fest,  status: 'going' },
    { user_id: ids.greg,  event_id: eventIds.prospect_fest,  status: 'going' },
    { user_id: ids.hana,  event_id: eventIds.prospect_fest,  status: 'interested' },
    // Series episode gets some love
    { user_id: ids.bob,   event_id: eventIds.series_ep1,     status: 'going' },
    { user_id: ids.hana,  event_id: eventIds.series_ep1,     status: 'interested' },
    // Frank (pending inbound) has a few interests — hints at future graph if Alice accepts
    { user_id: ids.frank, event_id: eventIds.jazz,           status: 'interested' },
    { user_id: ids.frank, event_id: eventIds.harlem_jazz,    status: 'going' },
    // --- Interested-only clusters for the map (BLUE) ---
    // This week
    { user_id: ids.bob,   event_id: eventIds.midtown_exhibit, status: 'interested' },
    { user_id: ids.greg,  event_id: eventIds.midtown_exhibit, status: 'interested' },
    { user_id: ids.dave,  event_id: eventIds.chelsea_gallery, status: 'interested' },
    { user_id: ids.hana,  event_id: eventIds.chelsea_gallery, status: 'interested' },
    { user_id: ids.bob,   event_id: eventIds.dumbo_walk,      status: 'interested' },
    { user_id: ids.dave,  event_id: eventIds.dumbo_walk,      status: 'interested' },
    { user_id: ids.hana,  event_id: eventIds.ues_gallery,     status: 'interested' },
    { user_id: ids.greg,  event_id: eventIds.ues_gallery,     status: 'interested' },
    // Next week
    { user_id: ids.bob,   event_id: eventIds.chinatown_food,  status: 'interested' },
    { user_id: ids.greg,  event_id: eventIds.chinatown_food,  status: 'interested' },
    { user_id: ids.dave,  event_id: eventIds.lic_market,      status: 'interested' },
    { user_id: ids.hana,  event_id: eventIds.lic_market,      status: 'interested' },
    // Two weeks out
    { user_id: ids.dave,  event_id: eventIds.tribeca_film,    status: 'interested' },
    { user_id: ids.hana,  event_id: eventIds.tribeca_film,    status: 'interested' },
    { user_id: ids.bob,   event_id: eventIds.greenpoint_pop,  status: 'interested' },
    { user_id: ids.greg,  event_id: eventIds.greenpoint_pop,  status: 'interested' },
    // --- FoF-only activity (only visible when "Friends only" toggle is OFF) ---
    { user_id: ids.ivy,   event_id: eventIds.gv_open_mic,     status: 'going' },
    { user_id: ids.jack,  event_id: eventIds.gv_open_mic,     status: 'interested' },
    { user_id: ids.kate,  event_id: eventIds.uws_hall,        status: 'interested' },
    { user_id: ids.mia,   event_id: eventIds.uws_hall,        status: 'going' },
    { user_id: ids.jack,  event_id: eventIds.fidi_rooftop,    status: 'going' },
    { user_id: ids.carol, event_id: eventIds.fidi_rooftop,    status: 'interested' },
    // --- Past-going interests so non-friend profiles (Mia, Eve, etc.) have
    //     top-neighborhood/top-venue stats to render ---
    { user_id: ids.mia,   event_id: eventIds.past_night,          status: 'going' },
    { user_id: ids.mia,   event_id: eventIds.past_bushwick_rave,  status: 'going' },
    { user_id: ids.mia,   event_id: eventIds.past_gallery,        status: 'going' },
    { user_id: ids.mia,   event_id: eventIds.past_soho_show,      status: 'going' },
    { user_id: ids.mia,   event_id: eventIds.past_wburg_karaoke,  status: 'going' },
    { user_id: ids.eve,   event_id: eventIds.past_soho_show,      status: 'going' },
    { user_id: ids.eve,   event_id: eventIds.past_wburg_karaoke,  status: 'going' },
    { user_id: ids.kate,  event_id: eventIds.past_gallery,        status: 'going' },
    { user_id: ids.kate,  event_id: eventIds.past_soho_show,      status: 'going' },
    { user_id: ids.ivy,   event_id: eventIds.past_book_club,      status: 'going' },
    { user_id: ids.ivy,   event_id: eventIds.past_wburg_karaoke,  status: 'going' },
    // --- Anchor event: 6 direct-friend RSVPs, mixed statuses ---
    { user_id: ids.bob,   event_id: eventIds.anchor_bash,  status: 'going' },
    { user_id: ids.dave,  event_id: eventIds.anchor_bash,  status: 'going' },
    { user_id: ids.greg,  event_id: eventIds.anchor_bash,  status: 'going' },
    { user_id: ids.hana,  event_id: eventIds.anchor_bash,  status: 'interested' },
    { user_id: ids.nora,  event_id: eventIds.anchor_bash,  status: 'going' },
    { user_id: ids.owen,  event_id: eventIds.anchor_bash,  status: 'interested' },
    // --- Mia-only FoF event so the initial fallback fires ---
    { user_id: ids.mia,   event_id: eventIds.mia_solo,     status: 'going' },
    // --- Alice-only solo RSVPs (no friend attending — exercises my-only pipeline) ---
    { user_id: ids.alice, event_id: eventIds.solo_yoga,           status: 'interested' },
    { user_id: ids.alice, event_id: eventIds.solo_farmers_market, status: 'going' },
    { user_id: ids.alice, event_id: eventIds.solo_book_talk,      status: 'going' },
    // --- Boost Bob's closeness score with Alice via extra shared past events ---
    { user_id: ids.bob,   event_id: eventIds.past_book_club, status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.past_gallery,   status: 'going' },
    { user_id: ids.alice, event_id: eventIds.past_wburg_karaoke, status: 'going' },
    { user_id: ids.bob,   event_id: eventIds.past_wburg_karaoke, status: 'going' },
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
