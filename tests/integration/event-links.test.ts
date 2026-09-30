// Event share links (/events/<id>?invite=<token>), end to end: the anon
// landing-page preview, the generic invite token the share sheet mints
// through the client, and "Add <name> as a friend" via redeem_invite_link.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anonClient, anyCuratedEventId, as, createEventAs, loadCast, type Cast } from './setup'

let cast: Cast
let eventId: string
let token: string
let privateEventId: string

beforeAll(async () => {
  cast = loadCast()
  eventId = await anyCuratedEventId()
  // ava going + two of her friends going, one friend merely interested.
  await admin.from('event_interests').insert([
    { user_id: cast.ava.id, event_id: eventId, status: 'going' },
    { user_id: cast.ben.id, event_id: eventId, status: 'going' },
    { user_id: cast.cara.id, event_id: eventId, status: 'going' },
    { user_id: cast.dan.id, event_id: eventId, status: 'interested' },
    { user_id: cast.zed.id, event_id: eventId, status: 'going' }, // stranger: not counted
  ])
  const { data } = await createEventAs('ava', { title: 'Ava private link test', visibility: 'friends_only' })
  privateEventId = data!.id
})
afterAll(async () => {
  await admin.from('event_interests').delete().eq('event_id', eventId).in('user_id', [cast.ava.id, cast.ben.id, cast.cara.id, cast.dan.id, cast.zed.id])
  await admin.from('events').delete().eq('id', privateEventId)
  await admin.from('friendships').delete().or(`requester_id.eq.${cast.zed.id},addressee_id.eq.${cast.zed.id}`)
  await admin.from('invite_links').delete().eq('user_id', cast.ava.id).is('target_phone_sha256', null)
})

describe('generic invite token (share sheet)', () => {
  it('the sharer mints one through the RPC; a second call returns the same token', async () => {
    const ava = await as('ava')
    const first = await ava.rpc('get_or_create_invite_token')
    expect(first.error).toBeNull()
    token = first.data as string
    expect(token).toMatch(/^[0-9a-f-]{36}$/)
    const again = await ava.rpc('get_or_create_invite_token')
    expect(again.data).toBe(token)
  })

  it('direct inserts are refused (2026-09-11 hardening) and anon cannot mint', async () => {
    const ava = await as('ava')
    const { error } = await ava.from('invite_links').insert({ user_id: cast.ava.id })
    expect(error?.code).toBe('42501')
    const anon = await anonClient().rpc('get_or_create_invite_token')
    expect(anon.error).not.toBeNull()
  })
})

describe('event_invite_preview (anon landing page)', () => {
  it('a plain link shows the event card and nothing about people', async () => {
    const { data, error } = await anonClient().rpc('event_invite_preview', { event_id: eventId })
    expect(error).toBeNull()
    expect(data.id).toBe(eventId)
    expect(typeof data.title).toBe('string')
    expect(data.inviter).toBeNull()
    expect(JSON.stringify(data)).not.toMatch(/Test"/)   // no cast names leak
  })

  it('with the token: inviter name + photo + RSVP and a COUNT of their friends going', async () => {
    const { data } = await anonClient().rpc('event_invite_preview', { event_id: eventId, invite_token: token })
    expect(data.inviter).toMatchObject({ name: 'Ava Test', rsvp: 'going', friends_going_count: 2, expired: false, redeemed: false })
    expect(data.inviter.id).toBeUndefined()
    expect(JSON.stringify(data)).not.toContain('Ben Test')   // names never
    expect(JSON.stringify(data)).not.toContain(cast.ava.id)
  })

  it('no RSVP from the inviter → no count', async () => {
    const { data: jonRow } = await admin.from('invite_links').insert({ user_id: cast.jon.id }).select('token').single()
    const { data } = await anonClient().rpc('event_invite_preview', { event_id: eventId, invite_token: jonRow!.token })
    expect(data.inviter).toMatchObject({ name: 'Jon Test', rsvp: null, friends_going_count: null })
    await admin.from('invite_links').delete().eq('user_id', cast.jon.id)
  })

  it('a bogus token degrades to the plain card; a missing event is null', async () => {
    const anon = anonClient()
    const bogus = await anon.rpc('event_invite_preview', { event_id: eventId, invite_token: '00000000-0000-4000-8000-000000000000' })
    expect(bogus.data.inviter).toBeNull()
    const missing = await anon.rpc('event_invite_preview', { event_id: '00000000-0000-4000-8000-000000000000' })
    expect(missing.data).toBeNull()
  })

  it("a friends-only event is visible only through its creator's token", async () => {
    const anon = anonClient()
    const plain = await anon.rpc('event_invite_preview', { event_id: privateEventId })
    expect(plain.data).toBeNull()
    const { data: zedRow } = await admin.from('invite_links').insert({ user_id: cast.zed.id }).select('token').single()
    const other = await anon.rpc('event_invite_preview', { event_id: privateEventId, invite_token: zedRow!.token })
    expect(other.data).toBeNull()
    await admin.from('invite_links').delete().eq('user_id', cast.zed.id)
    const creator = await anon.rpc('event_invite_preview', { event_id: privateEventId, invite_token: token })
    expect(creator.data?.title).toBe('Ava private link test')
  })
})

describe('"Add <name> as a friend" (redeem_invite_link with a generic token)', () => {
  it('a stranger connects on tap; a second tap says already_friends; the inviter is told self', async () => {
    const zed = await as('zed')
    const first = await zed.rpc('redeem_invite_link', { invite_token: token })
    expect(first.data.status).toBe('success')
    expect(first.data.inviter_id).toBe(cast.ava.id)
    const { data: friends } = await zed.rpc('friend_ids_of_viewer')
    expect((friends as string[]).map(String)).toContain(cast.ava.id)
    const again = await zed.rpc('redeem_invite_link', { invite_token: token })
    expect(again.data.status).toBe('already_friends')
    const self = await (await as('ava')).rpc('redeem_invite_link', { invite_token: token })
    expect(self.data.status).toBe('self')
  })

  it('signed out, the RPC refuses', async () => {
    const { data } = await anonClient().rpc('redeem_invite_link', { invite_token: token })
    expect(data.status).toBe('unauthenticated')
  })
})
