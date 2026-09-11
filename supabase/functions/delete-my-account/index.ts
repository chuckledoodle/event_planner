// Delete the caller's own account. Required by Apple 5.1.1(v) for App Store.
//
// Flow:
// 1. Read JWT from Authorization header
// 2. Verify it via the anon client (getUser(jwt) returns null if invalid)
// 3. Use admin (service role) to remove what the FK cascade would orphan:
//    user-created events + series (created_by only SET NULLs, leaving rows
//    nobody can see) and the avatars/<uid>/ storage prefix.
// 4. Delete auth.users → cascades to public.users and everything FK-linked
//    (event_interests, friendships, invite_links, phones, tokens, ...)
//
// Cannot be done from the client: auth.admin.deleteUser requires service role.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
      status: 401,
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  const jwt = authHeader.replace(/^Bearer\s+/i, '')
  const anon = createClient(url, anonKey)
  const { data: userData, error: userErr } = await anon.auth.getUser(jwt)
  if (userErr || !userData.user) {
    return new Response(JSON.stringify({ error: 'Invalid token' }), {
      status: 401,
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const uid = userData.user.id

  // Orphan cleanup first; each step logs and continues so a storage hiccup
  // never blocks the deletion Apple requires.
  const { error: evErr } = await admin
    .from('events')
    .delete()
    .eq('created_by', uid)
    .eq('source', 'user_created')
  if (evErr) console.error('[delete-my-account] events cleanup failed', evErr.message)

  const { error: seriesErr } = await admin.from('series').delete().eq('created_by', uid)
  if (seriesErr) console.error('[delete-my-account] series cleanup failed', seriesErr.message)

  const { data: objects, error: listErr } = await admin.storage.from('avatars').list(uid)
  if (listErr) console.error('[delete-my-account] avatar list failed', listErr.message)
  if (objects && objects.length > 0) {
    const { error: rmErr } = await admin.storage
      .from('avatars')
      .remove(objects.map((o) => `${uid}/${o.name}`))
    if (rmErr) console.error('[delete-my-account] avatar remove failed', rmErr.message)
  }

  const { error: delErr } = await admin.auth.admin.deleteUser(uid)
  if (delErr) {
    return new Response(JSON.stringify({ error: delErr.message }), {
      status: 500,
      headers: { ...CORS, 'content-type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...CORS, 'content-type': 'application/json' },
  })
})
