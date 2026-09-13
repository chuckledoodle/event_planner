// Contact matching (hashes in, only matches out) and account deletion.
import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anonClient, as, createEventAs, emailOf, invokeAs, loadCast, PASSWORD, sha256, SUPABASE_URL, ANON_KEY, type Cast } from './setup'

let cast: Cast
beforeAll(() => { cast = loadCast() })

describe('match-contacts', () => {
  it('returns strangers on Atlas for known phone/email hashes; hides existing friends; echoes nothing unknown', async () => {
    const unknownPhone = sha256('+12125559999')
    const res = await invokeAs('ava', 'match-contacts', {
      phoneHashes: [sha256(cast.gia.phone), sha256(cast.ben.phone), unknownPhone],
      emailHashes: [sha256(cast.hal.email)],
    })
    expect(res.status).toBe(200)
    const matches = res.json.matches as { id: string; name: string; hashes: string[] }[]
    const ids = matches.map((m) => m.id)
    expect(ids).toContain(cast.gia.id)        // stranger, by phone
    expect(ids).toContain(cast.hal.id)        // stranger, by email
    expect(ids).not.toContain(cast.ben.id)    // already a friend: not re-offered
    expect(JSON.stringify(res.json)).not.toContain(unknownPhone)
    expect(JSON.stringify(res.json)).not.toContain('@')
  })

  it('does not surface a user who turned discoverability off', async () => {
    const res = await invokeAs('ava', 'match-contacts', { phoneHashes: [sha256(cast.ivy.phone)] })
    expect(res.status).toBe(200)
    expect((res.json.matches as { id: string }[]).map((m) => m.id)).not.toContain(cast.ivy.id)
  })

  it('requires a signed-in caller', async () => {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/match-contacts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON_KEY },
      body: JSON.stringify({ phoneHashes: [sha256(cast.ben.phone)] }),
    })
    expect(res.status).toBe(401)
  })
})

describe('delete-my-account', () => {
  it('removes the auth user, the profile row, and their user-created events', async () => {
    const email = emailOf('tmp-delete')
    const { data: made, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: 'Tmp Delete' } })
    expect(error).toBeNull()
    const uid = made.user.id
    const client = anonClient()
    const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD })
    expect(signIn.error).toBeNull()
    const ev = await client.from('events').insert({
      title: 'Tmp event', description: '', date: new Date(Date.now() + 86400000).toISOString(), venue_name: 'x', source: 'user_created', created_by: uid,
    }).select('id').single()
    expect(ev.error).toBeNull()

    const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-my-account`, {
      method: 'POST', headers: { apikey: ANON_KEY, Authorization: `Bearer ${signIn.data.session!.access_token}` },
    })
    expect(res.status).toBe(200)

    const gone = await admin.auth.admin.getUserById(uid)
    expect(gone.data.user ?? null).toBeNull()
    const { data: profile } = await admin.from('users').select('id').eq('id', uid)
    expect(profile).toHaveLength(0)
    const { data: events } = await admin.from('events').select('id').eq('id', ev.data!.id)
    expect(events).toHaveLength(0)
  })
})
