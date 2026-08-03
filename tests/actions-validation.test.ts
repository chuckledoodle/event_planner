import { describe, it, expect } from 'vitest'

// Pure validation logic extracted from actions — tests the rules without hitting Supabase.
// These mirror the guards in app/(protected)/explore/actions.ts and profile/actions.ts.

function validateCreateEvent(fields: {
  title: string
  venueName?: string
  streetAddress?: string
  neighborhood?: string
  dateInput: string
  externalUrl?: string
}): string | null {
  const title = fields.title.trim()
  const venueName = (fields.venueName ?? '').trim()
  const streetAddress = (fields.streetAddress ?? '').trim()
  const neighborhood = (fields.neighborhood ?? '').trim()
  const { dateInput } = fields

  if (!title || title.length > 200) return 'Title is required (max 200 chars)'
  if (venueName && venueName.length > 200) return 'Venue is too long (max 200 chars)'
  if (streetAddress && streetAddress.length > 300) return 'Address is too long (max 300 chars)'
  if (!dateInput) return 'Date is required'

  const date = new Date(dateInput)
  if (isNaN(date.getTime())) return 'Invalid date'
  if (date < new Date()) return 'Date must be in the future'

  // Post-geocode guarantee: server tries address → venue POI lookup → neighborhood
  // centroid. In the pure-validation test we approximate that as: at least one
  // of address or neighborhood must be present (venue-only relies on live POI
  // lookup and can't be validated statically).
  if (!streetAddress && !neighborhood) return 'We couldn\'t place this event on the map. Add a street address or pick a neighborhood so it can appear for your friends.'

  return null
}

function validateProfile(name: string, bio: string): string | null {
  const trimmed = name.trim()
  const trimmedBio = bio.trim()
  if (!trimmed) return 'Name is required'
  if (trimmed.length > 100) return 'Name must be 100 characters or fewer'
  if (trimmedBio.length > 500) return 'Bio must be 500 characters or fewer'
  return null
}

describe('createUserEvent validation', () => {
  const futureDate = new Date(Date.now() + 86400_000).toISOString()
  const validBase = { title: 'Test Event', streetAddress: '123 Wythe Ave', dateInput: futureDate }

  it('accepts a valid event with just an address', () => {
    expect(validateCreateEvent(validBase)).toBeNull()
  })

  it('accepts a valid event with just a neighborhood', () => {
    expect(validateCreateEvent({ ...validBase, streetAddress: undefined, neighborhood: 'Williamsburg' })).toBeNull()
  })

  it('accepts a valid event with both address and neighborhood', () => {
    expect(validateCreateEvent({ ...validBase, neighborhood: 'Williamsburg' })).toBeNull()
  })

  it('rejects empty title', () => {
    expect(validateCreateEvent({ ...validBase, title: '' })).toMatch(/title/i)
  })

  it('rejects whitespace-only title', () => {
    expect(validateCreateEvent({ ...validBase, title: '   ' })).toMatch(/title/i)
  })

  it('rejects title over 200 chars', () => {
    expect(validateCreateEvent({ ...validBase, title: 'a'.repeat(201) })).toMatch(/title/i)
  })

  it('accepts title of exactly 200 chars', () => {
    expect(validateCreateEvent({ ...validBase, title: 'a'.repeat(200) })).toBeNull()
  })

  it('rejects when both address and neighborhood are empty', () => {
    expect(validateCreateEvent({ ...validBase, streetAddress: undefined })).toMatch(/street address or pick a neighborhood/i)
  })

  it('rejects venue over 200 chars', () => {
    expect(validateCreateEvent({ ...validBase, venueName: 'v'.repeat(201) })).toMatch(/venue/i)
  })

  it('rejects address over 300 chars', () => {
    expect(validateCreateEvent({ ...validBase, streetAddress: 'a'.repeat(301) })).toMatch(/address/i)
  })

  it('rejects empty date', () => {
    expect(validateCreateEvent({ ...validBase, dateInput: '' })).toMatch(/date/i)
  })

  it('rejects invalid date string', () => {
    expect(validateCreateEvent({ ...validBase, dateInput: 'not-a-date' })).toMatch(/invalid date/i)
  })

  it('rejects a date in the past', () => {
    const pastDate = new Date(Date.now() - 86400_000).toISOString()
    expect(validateCreateEvent({ ...validBase, dateInput: pastDate })).toMatch(/future/i)
  })
})

describe('updateProfile validation', () => {
  it('accepts valid name and bio', () => {
    expect(validateProfile('Alice', 'Loves events')).toBeNull()
  })

  it('rejects empty name', () => {
    expect(validateProfile('', 'bio')).toMatch(/name/i)
  })

  it('rejects whitespace-only name', () => {
    expect(validateProfile('   ', 'bio')).toMatch(/name/i)
  })

  it('rejects name over 100 chars', () => {
    expect(validateProfile('a'.repeat(101), '')).toMatch(/100/i)
  })

  it('accepts name of exactly 100 chars', () => {
    expect(validateProfile('a'.repeat(100), '')).toBeNull()
  })

  it('rejects bio over 500 chars', () => {
    expect(validateProfile('Alice', 'b'.repeat(501))).toMatch(/500/i)
  })

  it('accepts bio of exactly 500 chars', () => {
    expect(validateProfile('Alice', 'b'.repeat(500))).toBeNull()
  })

  it('accepts empty bio', () => {
    expect(validateProfile('Alice', '')).toBeNull()
  })
})
