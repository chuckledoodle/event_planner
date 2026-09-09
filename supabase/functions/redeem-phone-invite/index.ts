// Redeem a number-bound invite (docs/specs/contact-sync-and-friend-discovery.md).
//
// Alice invited Bob by picking him from her contacts; the invite row holds
// sha256(Bob's E.164). Bob signs up, enters his number with the token from
// the link present. If the number he typed hashes to the invite target, the
// link *is* the proof of ownership (it was texted to that number), so the
// phone is confirmed without an OTP.
//
// SINGLE WRITE PATH PRESERVED: this never touches public.user_phones. It
// confirms the phone through auth.admin.updateUserById({ phone_confirm }),
// and the existing sync_verified_phone trigger mirrors it -- exactly as an
// SMS code would. Needs the service role, hence an Edge Function.
//
// Side effects on success: friendship accepted both ways, invite marked
// redeemed, inviter pushed. A hash mismatch has NO side effects and returns
// 'mismatch' so the client falls back to the normal OTP flow.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { parsePhoneNumberFromString } from 'npm:libphonenumber-js@1'

import { sendPush } from '../_shared/push.ts'
import { createAdminClient } from '../_shared/supabase.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Bare (no +) numbers are read as US, matching the client's default; any
// valid international number in E.164 form is accepted.
const DEFAULT_COUNTRY = 'US'

type Status =
  | 'success'
  | 'mismatch'
  | 'invalid'
  | 'expired'
  | 'self'
  | 'phone_taken'
  | 'invalid_phone'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) return json({ error: 'Server misconfigured' }, 500)

  const jwt = authHeader.replace(/^Bearer\s+/i, '')
  const anon = createClient(url, anonKey)
  const { data: userData, error: userErr } = await anon.auth.getUser(jwt)
  if (userErr || !userData.user) return json({ error: 'Invalid token' }, 401)
  const callerId = userData.user.id

  let body: { token?: unknown; phone?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }
  if (typeof body.token !== 'string' || typeof body.phone !== 'string') {
    return json({ error: 'Expected { token: string, phone: string }' }, 400)
  }

  // Same normalization as mobile/src/lib/phone.ts#toE164: default country
  // US, must be a valid number. The client sends E.164 (with +) once the
  // user has picked a country, so the default only matters for bare input.
  const parsed = parsePhoneNumberFromString(body.phone.trim(), DEFAULT_COUNTRY)
  if (!parsed || !parsed.isValid()) {
    return json({ status: 'invalid_phone' satisfies Status })
  }
  const e164 = parsed.number
  const hash = await sha256Hex(e164)

  const admin = createAdminClient()

  const { data: invite, error: inviteErr } = await admin
    .from('invite_links')
    .select('id, user_id, target_phone_sha256, expires_at, redeemed_by')
    .eq('token', body.token)
    .maybeSingle()
  if (inviteErr) return json({ error: 'Lookup failed' }, 500)
  if (!invite || !invite.target_phone_sha256 || invite.redeemed_by) {
    return json({ status: 'invalid' satisfies Status })
  }
  if (invite.expires_at && new Date(invite.expires_at as string) < new Date()) {
    return json({ status: 'expired' satisfies Status })
  }
  if (invite.user_id === callerId) return json({ status: 'self' satisfies Status })
  if (invite.target_phone_sha256 !== hash) return json({ status: 'mismatch' satisfies Status })

  // GoTrue enforces phone uniqueness too, but check first so the failure
  // is a clean status rather than a generic auth error.
  const { data: taken } = await admin
    .from('user_phones')
    .select('user_id')
    .eq('phone_sha256', hash)
    .neq('user_id', callerId)
    .maybeSingle()
  if (taken) return json({ status: 'phone_taken' satisfies Status })

  // Confirm the phone. The sync_verified_phone trigger on auth.users
  // mirrors it into user_phones.
  const { error: confirmErr } = await admin.auth.admin.updateUserById(callerId, {
    phone: e164,
    phone_confirm: true,
  })
  if (confirmErr) {
    console.error('[redeem-phone-invite] phone confirm failed', confirmErr.message)
    return json({ error: 'Could not confirm phone' }, 500)
  }

  const inviterId = invite.user_id as string

  // Friendship: accepted in whichever direction a row already exists,
  // otherwise created accepted (mirrors redeem_invite_link).
  const { data: existing } = await admin
    .from('friendships')
    .select('id, status')
    .or(
      `and(requester_id.eq.${callerId},addressee_id.eq.${inviterId}),and(requester_id.eq.${inviterId},addressee_id.eq.${callerId})`,
    )
    .limit(1)
    .maybeSingle()
  if (existing && existing.status !== 'accepted') {
    await admin
      .from('friendships')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('id', existing.id)
  } else if (!existing) {
    await admin.from('friendships').insert({
      requester_id: callerId,
      addressee_id: inviterId,
      status: 'accepted',
      accepted_at: new Date().toISOString(),
    })
  }

  await admin
    .from('invite_links')
    .update({ redeemed_by: callerId, redeemed_at: new Date().toISOString() })
    .eq('id', invite.id)

  const [{ data: inviter }, { data: me }] = await Promise.all([
    admin.from('users').select('id, name, profile_photo_url').eq('id', inviterId).maybeSingle(),
    admin.from('users').select('name').eq('id', callerId).maybeSingle(),
  ])

  // Gated by the recipient's friend_request preference: same category of
  // "someone connected with you", and it avoids a new preference type.
  try {
    await sendPush({
      recipientUserId: inviterId,
      notificationType: 'friend_request',
      title: 'Our Atlas',
      body: `${me?.name ?? 'Someone you invited'} joined from your invite.`,
      data: { type: 'invite_joined', friendId: callerId },
      threadId: 'friend-requests',
    })
  } catch (err) {
    console.error('[redeem-phone-invite] push failed', err)
  }

  return json({ status: 'success' satisfies Status, inviter })
})
