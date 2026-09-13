// Integration-test harness: a seeded cast of test users on the DEV Supabase
// project, each driven through the same anon-key client the app uses (their
// own JWT, never the service role) so RLS, RPCs and edge functions are
// exercised exactly as the phone exercises them. The admin client exists
// only to seed and clean up.
//
// Cast (emails <name>@atlastest.example, one shared password):
//   Group A: ava, ben, cara, dan, eve      Group B: finn, gia, hal, ivy, jon
//   Bridge: eve <-> finn.  ben is_bridge=false.  ivy is_discoverable=false.
//   zed: stranger, no friends (the adversary in privacy tests).
// Seeded once per run by global-setup.ts; tests sign in as needed.

import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
export const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!
if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) throw new Error('Supabase env missing from .env.local')
if (SUPABASE_URL.includes('pctwlpxzqyyxwqearegz')) throw new Error('Refusing to run integration tests against PROD')

export const TEST_DOMAIN = 'atlastest.example'
export const PASSWORD = 'AtlasTest!2026'
export const CAST_FILE = path.resolve(__dirname, '.cast.json')

export const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

export type CastName = 'ava' | 'ben' | 'cara' | 'dan' | 'eve' | 'finn' | 'gia' | 'hal' | 'ivy' | 'jon' | 'zed'
export const CAST: Record<CastName, { phone: string; is_bridge?: boolean; is_discoverable?: boolean }> = {
  ava: { phone: '+12125550101' },
  ben: { phone: '+12125550102', is_bridge: false },
  cara: { phone: '+12125550103' },
  dan: { phone: '+12125550104' },
  eve: { phone: '+12125550105' },
  finn: { phone: '+12125550106' },
  gia: { phone: '+12125550107' },
  hal: { phone: '+12125550108' },
  ivy: { phone: '+12125550109', is_discoverable: false },
  jon: { phone: '+12125550110' },
  zed: { phone: '+12125550111' },
}
export const FRIENDSHIPS: [CastName, CastName][] = [
  ['ava', 'ben'], ['ava', 'cara'], ['ava', 'dan'], ['ben', 'cara'], ['cara', 'dan'], ['dan', 'eve'], ['ava', 'eve'],
  ['finn', 'gia'], ['finn', 'hal'], ['gia', 'hal'], ['hal', 'ivy'], ['ivy', 'jon'], ['finn', 'jon'],
  ['eve', 'finn'],
]

export const emailOf = (name: string) => `${name}@${TEST_DOMAIN}`
export const displayName = (name: string) => `${name[0].toUpperCase()}${name.slice(1)} Test`
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export type Cast = Record<CastName, { id: string; email: string; phone: string }>

export function loadCast(): Cast {
  return JSON.parse(readFileSync(CAST_FILE, 'utf8')) as Cast
}

export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** A client signed in as one cast member. Memoised per test file. */
const signedIn = new Map<CastName, Promise<SupabaseClient>>()
export function as(name: CastName): Promise<SupabaseClient> {
  let p = signedIn.get(name)
  if (!p) {
    p = (async () => {
      const client = anonClient()
      const { error } = await client.auth.signInWithPassword({ email: emailOf(name), password: PASSWORD })
      if (error) throw new Error(`sign-in failed for ${name}: ${error.message}`)
      return client
    })()
    signedIn.set(name, p)
  }
  return p
}

export async function jwtOf(name: CastName): Promise<string> {
  const client = await as(name)
  const { data } = await client.auth.getSession()
  return data.session!.access_token
}

/** Call an edge function as a cast member (the app's supabase.functions.invoke path). */
export async function invokeAs(name: CastName, fn: string, body: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${await jwtOf(name)}` },
    body: JSON.stringify(body),
  })
  return { status: res.status, json: await res.json().catch(() => null) }
}

/** Every test user currently on the project (by email domain). */
export async function listTestAuthUsers() {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 500 })
  if (error) throw error
  return data.users.filter((u) => u.email?.endsWith(`@${TEST_DOMAIN}`))
}

/** Remove every test user and what the FK cascade would orphan. */
export async function resetCast() {
  const users = await listTestAuthUsers()
  const ids = users.map((u) => u.id)
  if (ids.length > 0) {
    await admin.from('events').delete().in('created_by', ids).eq('source', 'user_created')
    await admin.from('series').delete().in('created_by', ids)
  }
  for (const u of users) {
    const { error } = await admin.auth.admin.deleteUser(u.id)
    if (error) throw new Error(`delete ${u.email}: ${error.message}`)
  }
  return ids.length
}

export async function seedCast(): Promise<Cast> {
  const cast = {} as Cast
  for (const [name, spec] of Object.entries(CAST) as [CastName, (typeof CAST)[CastName]][]) {
    const { data, error } = await admin.auth.admin.createUser({
      email: emailOf(name),
      password: PASSWORD,
      email_confirm: true,
      // Confirmed phone → sync_verified_phone mirrors it into user_phones,
      // the only source match-contacts reads.
      phone: spec.phone,
      phone_confirm: true,
      user_metadata: { full_name: displayName(name) },
    })
    if (error) throw new Error(`create ${name}: ${error.message}`)
    cast[name] = { id: data.user.id, email: emailOf(name), phone: spec.phone }
    const patch: Record<string, boolean> = {}
    if (spec.is_bridge === false) patch.is_bridge = false
    if (spec.is_discoverable === false) patch.is_discoverable = false
    if (Object.keys(patch).length > 0) {
      const { error: e2 } = await admin.from('users').update(patch).eq('id', data.user.id)
      if (e2) throw new Error(`flags ${name}: ${e2.message}`)
    }
  }
  const rows = FRIENDSHIPS.map(([a, b]) => ({
    requester_id: cast[a].id,
    addressee_id: cast[b].id,
    status: 'accepted',
    accepted_at: new Date().toISOString(),
  }))
  const { error } = await admin.from('friendships').insert(rows)
  if (error) throw new Error(`friendships: ${error.message}`)
  return cast
}

/** Pick one curated (non-user) upcoming event for RSVP tests. */
export async function anyCuratedEventId(): Promise<string> {
  const { data, error } = await admin
    .from('events')
    .select('id')
    .neq('source', 'user_created')
    .is('hidden_at', null)
    .gte('date', new Date().toISOString())
    .limit(1)
  if (error || !data?.[0]) throw new Error('no curated event on dev to RSVP to')
  return data[0].id
}

/** Insert a user-created event as `name` through their own client (RLS applies). */
export async function createEventAs(
  name: CastName,
  opts: { title: string; visibility?: 'friends_only' | 'friends_of_friends' | 'public'; daysAhead?: number },
) {
  const client = await as(name)
  const cast = loadCast()
  const date = new Date(Date.now() + (opts.daysAhead ?? 7) * 86400000).toISOString()
  const row: Record<string, unknown> = {
    title: opts.title,
    description: '',
    date,
    venue_name: 'Test Venue',
    source: 'user_created',
    created_by: cast[name].id,
  }
  if (opts.visibility) row.visibility = opts.visibility
  return client.from('events').insert(row).select('id, visibility').single()
}
