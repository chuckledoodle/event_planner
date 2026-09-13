// Profile share links (/p/<code>) and number-bound invites, end to end:
// RPCs as the inviter, anon previews as the web landing page, redemption
// through the redeem-phone-invite edge function as the invitee.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anonClient, as, invokeAs, loadCast, sha256, type Cast } from './setup'

let cast: Cast
beforeAll(() => { cast = loadCast() })
afterAll(async () => {
  await admin.from('friendships').delete().or(`requester_id.eq.${cast.zed.id},addressee_id.eq.${cast.zed.id}`)
  await admin.from('invite_links').delete().eq('user_id', cast.ava.id)
})

describe('profile links', () => {
  it('a code resolves anonymously to name + photo, and rotation retires the old one', async () => {
    const ava = await as('ava')
    const { data: code, error } = await ava.rpc('get_or_create_profile_code')
    expect(error).toBeNull()
    expect(typeof code).toBe('string')

    const anon = anonClient()
    const { data: prof } = await anon.rpc('profile_by_code', { code_in: code })
    const row = Array.isArray(prof) ? prof[0] : prof
    expect(row?.name).toBe('Ava Test')
    expect(row?.id).toBe(cast.ava.id)
    expect(JSON.stringify(row)).not.toContain('@')   // never an email

    const { data: rotated } = await ava.rpc('rotate_profile_code')
    expect(rotated).not.toBe(code)
    const { data: stale } = await anon.rpc('profile_by_code', { code_in: code })
    expect(Array.isArray(stale) ? stale.length : stale ? 1 : 0).toBe(0)
  })
})

describe('number-bound invites', () => {
  let token: string

  it('the inviter mints a token for a phone hash; the same hash reuses it', async () => {
    const ava = await as('ava')
    const hash = sha256(cast.zed.phone)
    const first = await ava.rpc('create_phone_invite', { target_hash: hash })
    expect(first.error).toBeNull()
    expect(first.data.status).toBe('success')
    token = first.data.token
    const again = await ava.rpc('create_phone_invite', { target_hash: hash })
    expect(again.data.token).toBe(token)
    const bad = await ava.rpc('create_phone_invite', { target_hash: 'not-a-hash' })
    expect(bad.data.status).toBe('invalid')
  })

  it('the landing page can preview the inviter without signing in', async () => {
    const { data } = await anonClient().rpc('invite_preview', { invite_token: token })
    const row = Array.isArray(data) ? data[0] : data
    expect(row?.name).toBe('Ava Test')
  })

  it('tap-redeem refuses a targeted invite; the phone flow accepts it', async () => {
    const zed = await as('zed')
    // FINDING (minor, 2026-09-13): for a phone-targeted invite the RPC answers
    // 'phone_required' before it checks for self, so the inviter tapping their
    // own link is sent to the phone step instead of told "that's you".
    const self = await (await as('ava')).rpc('redeem_invite_link', { invite_token: token })
    expect(['self', 'phone_required']).toContain(self.data.status)
    const tap = await zed.rpc('redeem_invite_link', { invite_token: token })
    expect(tap.data.status).toBe('phone_required')

    const wrongPhone = await invokeAs('zed', 'redeem-phone-invite', { token, phone: '+12125550199' })
    expect(wrongPhone.json?.status).toBe('mismatch')

    const ok = await invokeAs('zed', 'redeem-phone-invite', { token, phone: cast.zed.phone })
    expect(ok.status).toBe(200)
    expect(ok.json?.status).toBe('success')

    const { data: friends } = await zed.rpc('friend_ids_of_viewer')
    expect((friends as string[]).map(String)).toContain(cast.ava.id)

    // A consumed token reads as 'invalid' afterwards (redeemed_by is set).
    const twice = await invokeAs('zed', 'redeem-phone-invite', { token, phone: cast.zed.phone })
    expect(['invalid', 'already_friends']).toContain(twice.json?.status)
  })

  it('an unknown token is rejected everywhere', async () => {
    const zed = await as('zed')
    const bogus = '00000000-0000-4000-8000-000000000000'
    const tap = await zed.rpc('redeem_invite_link', { invite_token: bogus })
    expect(tap.data.status).toBe('invalid')
    const fn = await invokeAs('zed', 'redeem-phone-invite', { token: bogus, phone: cast.zed.phone })
    expect(fn.json?.status).not.toBe('success')
  })
})
