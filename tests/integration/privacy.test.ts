// The adversary suite: what a signed-in stranger (zed) can and cannot see or
// do. Every case here corresponds to a rule in the 2026-09-11 migrations.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anyCuratedEventId, as, createEventAs, loadCast, type Cast } from './setup'

let cast: Cast
let danPrivateEvent: string
let eveFofEvent: string
let curated: string

beforeAll(async () => {
  cast = loadCast()
  curated = await anyCuratedEventId()
  const a = await createEventAs('dan', { title: 'Dan private dinner', visibility: 'friends_only' })
  const b = await createEventAs('eve', { title: 'Eve open house', visibility: 'friends_of_friends' })
  if (a.error || b.error) throw new Error(`seed events: ${a.error?.message ?? b.error?.message}`)
  danPrivateEvent = a.data.id
  eveFofEvent = b.data.id
  // RSVPs used below
  await admin.from('event_interests').upsert([
    { user_id: cast.dan.id, event_id: danPrivateEvent, status: 'going' },
    { user_id: cast.ava.id, event_id: curated, status: 'interested' },
  ], { onConflict: 'user_id,event_id' })
})

afterAll(async () => {
  await admin.from('events').delete().in('id', [danPrivateEvent, eveFofEvent])
  await admin.from('event_interests').delete().eq('user_id', cast.ava.id).eq('event_id', curated)
  await admin.from('event_shares').delete().eq('sender_id', cast.ava.id)
  await admin.from('user_blocks').delete().eq('blocker_id', cast.ava.id)
})

describe('users table', () => {
  it('profile columns are readable, email / hash / presence are not', async () => {
    const zed = await as('zed')
    const ok = await zed.from('users').select('id, name, profile_photo_url, bio').eq('id', cast.ava.id).single()
    expect(ok.error).toBeNull()
    expect(ok.data?.name).toBe('Ava Test')
    for (const col of ['email', 'email_sha256', 'last_seen_at']) {
      const { error } = await zed.from('users').select(col).eq('id', cast.ava.id)
      expect(error?.code, col).toBe('42501')
    }
  })

  it('a user can change their name but not their email; and not other people', async () => {
    const zed = await as('zed')
    const mine = await zed.from('users').update({ bio: 'hello' }).eq('id', cast.zed.id).select('bio')
    expect(mine.data?.[0]?.bio).toBe('hello')
    const email = await zed.from('users').update({ email: cast.ava.email }).eq('id', cast.zed.id)
    expect(email.error?.code).toBe('42501')
    const other = await zed.from('users').update({ name: 'Hacked' }).eq('id', cast.ava.id).select('id')
    expect(other.data ?? []).toHaveLength(0)
  })
})

describe('events visibility', () => {
  it('friends_only: friend sees, friend-of-friend and stranger do not', async () => {
    const see = async (who: 'ava' | 'finn' | 'zed') =>
      (await (await as(who)).from('events').select('id').eq('id', danPrivateEvent)).data?.length ?? 0
    expect(await see('ava')).toBe(1)   // dan's friend
    expect(await see('finn')).toBe(0)  // fof of dan via eve
    expect(await see('zed')).toBe(0)
  })

  it('friends_of_friends: friend and fof see, stranger does not', async () => {
    const see = async (who: 'finn' | 'hal' | 'zed') =>
      (await (await as(who)).from('events').select('id').eq('id', eveFofEvent)).data?.length ?? 0
    expect(await see('finn')).toBe(1)  // eve's friend
    expect(await see('hal')).toBe(1)   // finn's friend, finn bridges
    expect(await see('zed')).toBe(0)
  })

  it('user-created events cannot be public, and default to friends_only', async () => {
    const pub = await createEventAs('zed', { title: 'Zed public', visibility: 'public' })
    expect(pub.error?.code).toBe('23514')
    const def = await createEventAs('zed', { title: 'Zed default' })
    expect(def.data?.visibility).toBe('friends_only')
    await admin.from('events').delete().eq('id', def.data!.id)
  })
})

describe('RSVP visibility', () => {
  it('a stranger cannot read RSVPs, even on a curated event; a friend can', async () => {
    const zed = await as('zed')
    const ben = await as('ben')
    const asZed = await zed.from('event_interests').select('user_id').eq('event_id', curated).eq('user_id', cast.ava.id)
    expect(asZed.data).toHaveLength(0)
    const asBen = await ben.from('event_interests').select('user_id').eq('event_id', curated).eq('user_id', cast.ava.id)
    expect(asBen.data).toHaveLength(1)
  })

  it('a stranger cannot dump RSVPs on a private event they cannot see', async () => {
    const zed = await as('zed')
    const { data } = await zed.from('event_interests').select('user_id').eq('event_id', danPrivateEvent)
    expect(data).toHaveLength(0)
  })

  it('aggregate counts are available to everyone without identities', async () => {
    const zed = await as('zed')
    const { data, error } = await zed.rpc('event_rsvp_counts', { event_ids: [curated, danPrivateEvent] })
    expect(error).toBeNull()
    const byId = new Map((data as { event_id: string; rsvp_count: number }[]).map((r) => [r.event_id, Number(r.rsvp_count)]))
    expect(byId.get(danPrivateEvent)).toBe(1)
    expect(byId.get(curated)).toBeGreaterThanOrEqual(1)
  })
})

describe('shares', () => {
  it('can only be sent to a direct friend', async () => {
    const ava = await as('ava')
    const toStranger = await ava.from('event_shares').insert({ sender_id: cast.ava.id, recipient_id: cast.zed.id, event_id: curated })
    expect(toStranger.error?.code).toBe('42501')
    const toFriend = await ava.from('event_shares').insert({ sender_id: cast.ava.id, recipient_id: cast.ben.id, event_id: curated }).select('id').single()
    expect(toFriend.error).toBeNull()
  })

  it('the recipient can mark read but not rewrite the share; a stranger sees nothing', async () => {
    const ben = await as('ben')
    const zed = await as('zed')
    const { data: share } = await ben.from('event_shares').select('id').eq('recipient_id', cast.ben.id).eq('sender_id', cast.ava.id).single()
    const read = await ben.from('event_shares').update({ read_at: new Date().toISOString() }).eq('id', share!.id).select('read_at')
    expect(read.error).toBeNull()
    const rewrite = await ben.from('event_shares').update({ sender_id: cast.zed.id }).eq('id', share!.id)
    expect(rewrite.error?.code).toBe('42501')
    const peek = await zed.from('event_shares').select('id').eq('id', share!.id)
    expect(peek.data).toHaveLength(0)
  })

  // 2026-09-22: a friend who already has an RSVP on the event doesn't need
  // the nudge; the policy refuses it (the sheet hides the checkbox first).
  it('cannot be sent to a friend who is already Going or Interested', async () => {
    const ava = await as('ava')
    const toDan = await ava.from('event_shares').insert({ sender_id: cast.ava.id, recipient_id: cast.dan.id, event_id: danPrivateEvent })
    expect(toDan.error?.code).toBe('42501')
    const toCara = await ava.from('event_shares').insert({ sender_id: cast.ava.id, recipient_id: cast.cara.id, event_id: danPrivateEvent }).select('id').single()
    expect(toCara.error).toBeNull()
  })

  it('a blocked friend cannot share to the blocker', async () => {
    const ava = await as('ava')
    const ben = await as('ben')
    await ava.from('user_blocks').insert({ blocker_id: cast.ava.id, blocked_id: cast.ben.id })
    const { error } = await ben.from('event_shares').insert({ sender_id: cast.ben.id, recipient_id: cast.ava.id, event_id: curated })
    expect(error?.code).toBe('42501')
  })
})

describe('tables clients must not write directly', () => {
  it('invite_links rows cannot be minted by a client', async () => {
    const zed = await as('zed')
    const { error } = await zed.from('invite_links').insert({ user_id: cast.zed.id })
    expect(error?.code).toBe('42501')
  })

  it('the ingest queue is invisible', async () => {
    const zed = await as('zed')
    const { error } = await zed.from('event_ingest_queue').select('id').limit(1)
    expect(error?.code).toBe('42501')
  })
})
