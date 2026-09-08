// Match a caller's hashed contact book against Atlas users.
//
// The client normalizes each contact phone to E.164 and each contact email
// to lower(trim(...)), SHA-256 hashes them on-device, and posts only the
// hex digests. This function answers which of those digests belong to a
// user the caller is allowed to discover.
//
// Two identifiers, different guarantees. A phone hash resolves through
// user_phones, which only ever holds SMS-verified numbers. An email hash
// resolves through users.email_sha256, which is generated from the email
// on the account -- unverified for password signups, provider-verified for
// Google/Apple. Email matching is exactly the lookup the existing
// EmailSearch already offers any signed-in user, just batched, so it adds
// no exposure that wasn't already there.
//
// VERIFIED-ONLY INVARIANT: this deliberately has no "is verified" filter,
// because it can't match an unverified number in the first place.
// public.user_phones is written exclusively by the sync_verified_phone
// trigger, fed from auth.users after GoTrue confirms an SMS code, and RLS
// blocks client writes outright. Verification is enforced by what can get
// into the table, not by what this query filters out -- so if the write
// policies ever come back, this filter has to come back with them.
//
// Privacy invariants (docs/specs/add-friends-from-contacts.md):
//   - Input hashes are never persisted or logged.
//   - Non-matching hashes are never echoed back; the caller learns nothing
//     about numbers that aren't on Atlas.
//   - A match reveals only what the caller could already see by searching
//     the same person by email: id, name, profile photo.
//
// Cannot run client-side: matching requires reading user_phones rows the
// caller has no RLS access to, so it needs the service role.

import { createClient } from 'jsr:@supabase/supabase-js@2'

import { createAdminClient } from '../_shared/supabase.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// A full address book is chunked by the client; this bounds one request,
// counting phone and email hashes together.
const MAX_HASHES_PER_REQUEST = 1000
// Lowercase hex SHA-256.
const SHA256_HEX = /^[0-9a-f]{64}$/

// Per-user rate limit, persisted in contact_sync_log so it holds across
// isolates. Counted per *request*: a large address book is several chunked
// requests per sync, so the budget is sized for ~5 full syncs a day.
const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 40

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) return json({ error: 'Server misconfigured' }, 500)

  // Verify the JWT via the anon client before touching anything privileged.
  const jwt = authHeader.replace(/^Bearer\s+/i, '')
  const anon = createClient(url, anonKey)
  const { data: userData, error: userErr } = await anon.auth.getUser(jwt)
  if (userErr || !userData.user) return json({ error: 'Invalid token' }, 401)
  const callerId = userData.user.id

  const admin = createAdminClient()

  const { count: recent, error: rateErr } = await admin
    .from('contact_sync_log')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', callerId)
    .gte('synced_at', new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString())
  if (rateErr) return json({ error: 'Lookup failed' }, 500)
  if ((recent ?? 0) >= RATE_LIMIT_MAX_REQUESTS) {
    return json({ error: 'Too many requests' }, 429)
  }

  let body: { phoneHashes?: unknown; emailHashes?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  if (!Array.isArray(body.phoneHashes) && !Array.isArray(body.emailHashes)) {
    return json({ error: 'Expected { phoneHashes?: string[], emailHashes?: string[] }' }, 400)
  }

  // Drop anything that isn't a well-formed digest rather than 400ing the
  // whole batch -- one malformed contact shouldn't sink the sync.
  const clean = (raw: unknown): string[] =>
    Array.isArray(raw)
      ? [...new Set(raw.filter(
          (h: unknown): h is string => typeof h === 'string' && SHA256_HEX.test(h),
        ))]
      : []

  const phoneHashes = clean(body.phoneHashes)
  const emailHashes = clean(body.emailHashes)

  if (phoneHashes.length + emailHashes.length > MAX_HASHES_PER_REQUEST) {
    return json({ error: `At most ${MAX_HASHES_PER_REQUEST} hashes per request` }, 400)
  }
  if (phoneHashes.length === 0 && emailHashes.length === 0) return json({ matches: [] })

  // Count only -- never which hashes, never who matched.
  const logSync = async (matchCount: number) => {
    await admin.from('contact_sync_log').insert({ user_id: callerId, match_count: matchCount })
  }

  // user id -> the caller's hashes that resolved to them. Echoing a hash the
  // caller supplied reveals nothing new (they already learn the match); it
  // lets the client pair the match with the address-book entry and, by
  // subtraction, build its own on-device "not on Our Atlas" list.
  const hashesByUser = new Map<string, string[]>()
  const add = (id: string, hash: string) => {
    const list = hashesByUser.get(id) ?? []
    list.push(hash)
    hashesByUser.set(id, list)
  }

  // `.in()` puts every value in the request URL; 500 64-char hashes is
  // ~32 KB and PostgREST rejects it. Look up in sub-batches small enough to
  // stay well under the limit, keeping the client contract at 1000/request.
  const LOOKUP_BATCH = 100
  for (let i = 0; i < phoneHashes.length; i += LOOKUP_BATCH) {
    const { data: phoneRows, error: phoneErr } = await admin
      .from('user_phones')
      .select('user_id, phone_sha256')
      .in('phone_sha256', phoneHashes.slice(i, i + LOOKUP_BATCH))
    if (phoneErr) {
      console.error('[match-contacts] phone lookup failed', phoneErr.message)
      return json({ error: 'Lookup failed' }, 500)
    }
    for (const row of phoneRows ?? []) add(row.user_id as string, row.phone_sha256 as string)
  }

  for (let i = 0; i < emailHashes.length; i += LOOKUP_BATCH) {
    const { data: emailRows, error: emailErr } = await admin
      .from('users')
      .select('id, email_sha256')
      .in('email_sha256', emailHashes.slice(i, i + LOOKUP_BATCH))
    if (emailErr) {
      console.error('[match-contacts] email lookup failed', emailErr.message)
      return json({ error: 'Lookup failed' }, 500)
    }
    for (const row of emailRows ?? []) add(row.id as string, row.email_sha256 as string)
  }

  const candidateIds = [...hashesByUser.keys()].filter((id) => id !== callerId)
  if (candidateIds.length === 0) {
    await logSync(0)
    return json({ matches: [] })
  }

  // Exclude anyone the caller already has a friendship row with, in either
  // direction: accepted (already friends) or pending (a request is already
  // outstanding one way or the other). friendship_status has no 'declined'
  // -- declining deletes the row -- so a declined pair can resurface here,
  // which matches how email search behaves today.
  const { data: friendshipRows, error: friendshipErr } = await admin
    .from('friendships')
    .select('requester_id, addressee_id')
    .or(`requester_id.eq.${callerId},addressee_id.eq.${callerId}`)
  if (friendshipErr) return json({ error: 'Lookup failed' }, 500)

  const connected = new Set(
    (friendshipRows ?? []).map((f) =>
      f.requester_id === callerId ? (f.addressee_id as string) : (f.requester_id as string),
    ),
  )

  // Blocks are bidirectional in effect, same as the friend-graph traversal
  // in get_friend_and_fof_user_ids.
  const { data: blockRows, error: blockErr } = await admin
    .from('user_blocks')
    .select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${callerId},blocked_id.eq.${callerId}`)
  if (blockErr) return json({ error: 'Lookup failed' }, 500)

  for (const b of blockRows ?? []) {
    connected.add(b.blocker_id === callerId ? (b.blocked_id as string) : (b.blocker_id as string))
  }

  const visibleIds = candidateIds.filter((id) => !connected.has(id))
  if (visibleIds.length === 0) {
    await logSync(0)
    return json({ matches: [] })
  }

  // is_discoverable is the same opt-out that governs friend-of-friend
  // visibility. Someone who turned it off isn't findable this way either.
  const { data: matches, error: matchErr } = await admin
    .from('users')
    .select('id, name, profile_photo_url')
    .in('id', visibleIds)
    .eq('is_discoverable', true)
  if (matchErr) return json({ error: 'Lookup failed' }, 500)

  const enriched = (matches ?? []).map((m) => ({ ...m, hashes: hashesByUser.get(m.id as string) ?? [] }))
  await logSync(enriched.length)
  return json({ matches: enriched })
})
