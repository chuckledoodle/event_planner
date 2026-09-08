// Guards the event-category taxonomy against drift. The category list is
// hand-mirrored across the web lib, the mobile lib, the edge _shared classifier,
// the LLM enums in classify.ts / extract.ts, and the Postgres enum — and a
// mismatch (e.g. a stale 'food'/'kids' literal in edge code) isn't caught by the
// web tsc since it excludes supabase/functions. This test reads each source as
// text and asserts they all agree.

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import path from 'path'
import { classifyEvent, isKidFamilyEvent, isCivicNoticeEvent, CATEGORIES } from '@/lib/event-categories'

const root = path.resolve(__dirname, '..')
const read = (p: string) => readFileSync(path.join(root, p), 'utf8')

// Members of an `export type EventCategory = 'a' | 'b' | …` block.
function unionCategories(src: string): string[] {
  const m = src.match(/export type EventCategory\s*=([\s\S]*?)(?:\n\n|\nexport |\ntype )/)
  if (!m) throw new Error('EventCategory union not found')
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort()
}

// Members of a `const NAME = [ 'a', 'b', … ] as const` array.
function constArray(src: string, name: string): string[] {
  const m = src.match(new RegExp(`const ${name}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`))
  if (!m) throw new Error(`${name} not found`)
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort()
}

// All values ever added to the public.event_category Postgres enum (create +
// alter add value) across every migration.
function dbEnumValues(): Set<string> {
  const dir = 'supabase/migrations'
  const vals = new Set<string>()
  for (const f of readdirSync(path.join(root, dir))) {
    if (!f.endsWith('.sql')) continue
    const src = read(`${dir}/${f}`)
    const create = src.match(/create type public\.event_category as enum\s*\(([\s\S]*?)\)/i)
    if (create) for (const m of create[1].matchAll(/'([a-z_]+)'/g)) vals.add(m[1])
    for (const m of src.matchAll(/alter type public\.event_category add value[^;]*'([a-z_]+)'/gi)) vals.add(m[1])
  }
  return vals
}

const files = {
  lib: read('lib/event-categories.ts'),
  mobile: read('mobile/src/lib/event-categories.ts'),
  shared: read('supabase/functions/_shared/event-categories.ts'),
  db: read('types/database.ts'),
  classify: read('supabase/functions/sync-curated-events/classify.ts'),
  extract: read('supabase/functions/sync-curated-events/extract.ts'),
}

describe('event category taxonomy stays in sync', () => {
  const canonical = CATEGORIES.map((c) => c.value).sort()

  it('CATEGORIES matches the web EventCategory union', () => {
    expect(unionCategories(files.lib)).toEqual(canonical)
  })

  it('mobile / edge / db EventCategory unions match the web one', () => {
    expect(unionCategories(files.mobile)).toEqual(canonical)
    expect(unionCategories(files.shared)).toEqual(canonical)
    expect(unionCategories(files.db)).toEqual(canonical)
  })

  it('LLM category enums (classify + extract) match', () => {
    expect(constArray(files.classify, 'CATEGORY_VALUES')).toEqual(canonical)
    expect(constArray(files.extract, 'CATEGORY_VALUES')).toEqual(canonical)
  })

  it('every category is a valid Postgres enum value', () => {
    const db = dbEnumValues()
    for (const c of canonical) expect(db.has(c), `'${c}' missing from event_category enum`).toBe(true)
  })
})

describe('classifyEvent', () => {
  it('classifies by keyword', () => {
    expect(classifyEvent({ title: 'Live Jazz Night' })).toBe('music')
    expect(classifyEvent({ title: 'Park Cleanup Volunteer Day' })).toBe('volunteer')
    expect(classifyEvent({ title: 'Just a Hangout' })).toBe('community')
  })

  it('never returns a retired category (food / kids)', () => {
    for (const t of ['Wine Tasting Dinner', 'Chef Pop-Up Supper', 'Toddler Storytime']) {
      const c = classifyEvent({ title: t })
      expect(c).not.toBe('food')
      expect(c).not.toBe('kids')
    }
  })
})

describe('isKidFamilyEvent', () => {
  it('flags kid / family / branded shows', () => {
    for (const t of ['Toddler Story Time', 'Family Movie Night', 'Teen Poetry', 'Disney On Ice']) {
      expect(isKidFamilyEvent(t), t).toBe(true)
    }
  })
  it('keeps adult events', () => {
    for (const t of ['Slavic Soul Party', 'Stand-Up Comedy', 'Bluegrass Jam']) {
      expect(isKidFamilyEvent(t), t).toBe(false)
    }
  })
})

describe('isCivicNoticeEvent', () => {
  it('flags agency notices, service drop-offs, school markers, bare observances', () => {
    for (const t of [
      'HPD in Your District - Council District 45',
      'Community Recycling Event - DUMBO',
      'Rights: Know Your Rights Market Rate Apartments Tenants and Good Cause Protection',
      'First Day of School',
      'Columbus Day',
      'Yom Kippur',
    ]) {
      expect(isCivicNoticeEvent(t), t).toBe(true)
    }
  })
  it('keeps parades, runs, festivals, and holiday-named events', () => {
    for (const t of [
      'Columbus Day Parade',
      '2026 Halloween Parade',
      'Community School District 29 Back to School Parade  Festival',
      'Tunnel to Towers 5K Run Walk',
      'Starlight Cinema in Van Cortlandt Park',
      'Free Adult Programs',
      'Musical Parade to Celebrate New School Opening',
    ]) {
      expect(isCivicNoticeEvent(t), t).toBe(false)
    }
  })
})
