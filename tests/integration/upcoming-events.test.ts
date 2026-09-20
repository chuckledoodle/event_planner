// upcoming_events is the one definition of "upcoming" (2026-09-20). Clients
// embed it from event_interests; these prove the embed, the filter, head
// counts and that events RLS still applies through the view.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anyCuratedEventId, as, loadCast, type Cast } from './setup'

let cast: Cast
let curated: string
let pastId: string
let futureId: string

async function seedEvent(title: string, offsetMs: number) {
  const { data, error } = await admin.from('events').insert({
    title, description: '', date: new Date(Date.now() + offsetMs).toISOString(),
    venue_name: 'Test Venue', source: 'user_created', created_by: cast.gia.id, visibility: 'friends_only',
  }).select('id').single()
  if (error) throw error
  return data.id as string
}

beforeAll(async () => {
  cast = loadCast()
  curated = await anyCuratedEventId()
  pastId = await seedEvent('Gia yesterday', -86400000)
  futureId = await seedEvent('Gia tomorrow', 86400000)
  await admin.from('event_interests').upsert([
    { user_id: cast.gia.id, event_id: pastId, status: 'going' },
    { user_id: cast.gia.id, event_id: curated, status: 'interested' },
  ], { onConflict: 'user_id,event_id' })
})
afterAll(async () => {
  await admin.from('event_interests').delete().eq('user_id', cast.gia.id)
  await admin.from('events').delete().in('id', [pastId, futureId])
})

describe('upcoming_events view', () => {
  it('inner embed from event_interests drops past events', async () => {
    const gia = await as('gia')
    const { data, error } = await gia.from('event_interests')
      .select('status, event:upcoming_events!inner(id,date)').eq('user_id', cast.gia.id)
    expect(error).toBeNull()
    const ids = (data ?? []).map((r) => (r.event as unknown as { id: string }).id)
    expect(ids).toContain(curated)
    expect(ids).not.toContain(pastId)
  })

  it('outer embed nulls the event for past rows; head count matches', async () => {
    const gia = await as('gia')
    const outer = await gia.from('event_interests')
      .select('status, event:upcoming_events(id)').eq('user_id', cast.gia.id)
    expect(outer.error).toBeNull()
    expect((outer.data ?? []).filter((r) => r.event === null)).toHaveLength(1)
    const cnt = await gia.from('event_interests')
      .select('id, event:upcoming_events!inner(date)', { count: 'exact', head: true }).eq('user_id', cast.gia.id)
    expect(cnt.error).toBeNull()
    expect(cnt.count).toBe(1)
  })

  it('events RLS applies through the view', async () => {
    const gia = await as('gia')
    const zed = await as('zed')
    expect((await gia.from('upcoming_events').select('id').eq('id', futureId)).data).toHaveLength(1)
    expect((await zed.from('upcoming_events').select('id').eq('id', futureId)).data ?? []).toHaveLength(0)
  })
})
