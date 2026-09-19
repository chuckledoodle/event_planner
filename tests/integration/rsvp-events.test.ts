// RSVP lifecycle and user-created events, as the app performs them.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anyCuratedEventId, as, createEventAs, loadCast, type Cast } from './setup'

let cast: Cast
let curated: string
let created: string[] = []

beforeAll(async () => {
  cast = loadCast()
  curated = await anyCuratedEventId()
})
afterAll(async () => {
  await admin.from('event_interests').delete().eq('user_id', cast.gia.id)
  if (created.length) await admin.from('events').delete().in('id', created)
})

describe('RSVP', () => {
  it('interested → going → removed, with the upsert the app uses', async () => {
    const gia = await as('gia')
    const up = (status: 'interested' | 'going') =>
      gia.from('event_interests').upsert({ user_id: cast.gia.id, event_id: curated, status }, { onConflict: 'user_id,event_id' })
    expect((await up('interested')).error).toBeNull()
    expect((await up('going')).error).toBeNull()
    const { data } = await gia.from('event_interests').select('status').eq('user_id', cast.gia.id).eq('event_id', curated)
    expect(data).toEqual([{ status: 'going' }])
    const del = await gia.from('event_interests').delete().eq('user_id', cast.gia.id).eq('event_id', curated).select('event_id')
    expect(del.data).toHaveLength(1)
  })

  it('cannot RSVP on someone else\'s behalf', async () => {
    const gia = await as('gia')
    const { error } = await gia.from('event_interests').insert({ user_id: cast.finn.id, event_id: curated, status: 'going' })
    expect(error?.code).toBe('42501')
  })

  // 2026-09-19: RSVPs are for upcoming events only. A past Going stays
  // readable (History) and removable, but can't be created or changed.
  it('cannot mark a past event, can still remove an old RSVP on one', async () => {
    const { data, error } = await createEventAs('gia', { title: 'Gia last week', daysAhead: -7 })
    expect(error).toBeNull()
    created.push(data!.id)
    const gia = await as('gia')
    const ins = await gia.from('event_interests').upsert(
      { user_id: cast.gia.id, event_id: data!.id, status: 'going' }, { onConflict: 'user_id,event_id' })
    expect(ins.error?.code).toBe('42501')
    await admin.from('event_interests').upsert(
      { user_id: cast.gia.id, event_id: data!.id, status: 'interested' }, { onConflict: 'user_id,event_id' })
    const upd = await gia.from('event_interests').update({ status: 'going' })
      .eq('user_id', cast.gia.id).eq('event_id', data!.id).select('status')
    expect(upd.data ?? []).toHaveLength(0)
    const del = await gia.from('event_interests').delete()
      .eq('user_id', cast.gia.id).eq('event_id', data!.id).select('event_id')
    expect(del.data).toHaveLength(1)
  })
})

describe('user-created events', () => {
  it('creator can edit and delete; a friend can read but not edit', async () => {
    const { data, error } = await createEventAs('gia', { title: 'Gia rooftop' })
    expect(error).toBeNull()
    created.push(data!.id)
    const gia = await as('gia')
    const finn = await as('finn')
    const edit = await gia.from('events').update({ title: 'Gia rooftop (moved)' }).eq('id', data!.id).select('title')
    expect(edit.data?.[0]?.title).toBe('Gia rooftop (moved)')
    const read = await finn.from('events').select('title').eq('id', data!.id)
    expect(read.data).toHaveLength(1)
    const edit2 = await finn.from('events').update({ title: 'nope' }).eq('id', data!.id).select('id')
    expect(edit2.data ?? []).toHaveLength(0)
    const del = await gia.from('events').delete().eq('id', data!.id).select('id')
    expect(del.data).toHaveLength(1)
    created = created.filter((id) => id !== data!.id)
  })

  it('cannot create an event attributed to someone else', async () => {
    const gia = await as('gia')
    const { error } = await gia.from('events').insert({
      title: 'Forged', description: '', date: new Date(Date.now() + 86400000).toISOString(),
      venue_name: 'x', source: 'user_created', created_by: cast.finn.id,
    })
    expect(error?.code).toBe('42501')
  })

  it('cannot insert a curated-source row', async () => {
    const gia = await as('gia')
    const { error } = await gia.from('events').insert({
      title: 'Fake TM', description: '', date: new Date(Date.now() + 86400000).toISOString(),
      venue_name: 'x', source: 'ticketmaster', created_by: cast.gia.id,
    })
    expect(error?.code).toBe('42501')
  })
})
