/**
 * Backfill / reclassify `category` on public.events using the current
 * classifyEvent rules. Idempotent: only writes rows whose stored value
 * differs from what classifyEvent now returns.
 *
 * Use cases:
 *   - First run after adding the `category` column (fills NULLs on ~all rows).
 *   - Any time keyword rules in lib/event-categories.ts change (recomputes
 *     all rows and writes just the ones whose category flipped).
 *
 * Usage: npm run backfill:categories
 */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { createClient } from '@supabase/supabase-js'
import { classifyEvent, type EventCategory } from '@/lib/event-categories'

const PAGE = 1000
const UPDATE_CHUNK = 100

// Only these sources derive their category from the keyword classifier, so
// only they may be recomputed here. Every other source sets category from
// source truth at ingest (Ticketmaster genre — self-heals via its daily
// re-upsert; curated adapters' preClassified/LLM; user picks), and keyword
// reclassification would CLOBBER it. Add a source here only if it genuinely
// keyword-classifies at ingest.
const KEYWORD_SOURCES = new Set(['nyc_gov'])

// Single-category sources: every event is this category regardless of title/
// venue. The backfill enforces it — this both repairs drift and covers rows
// outside an adapter's re-ingest window (e.g. Screen Slate's 14-day fetch).
const SOURCE_FIXED: Record<string, EventCategory> = {
  screen_slate: 'film',
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const supabase = createClient(url, key)

  console.log(`Target: ${url}\n`)

  // Page through all events, id-cursor style so we don't miss rows if new
  // ones arrive mid-run.
  let lastId = ''
  let scanned = 0
  const pending: { id: string; category: EventCategory }[] = []

  while (true) {
    let q = supabase
      .from('events')
      .select('id, title, venue_name, source, category')
      .order('id', { ascending: true })
      .limit(PAGE)
    if (lastId) q = q.gt('id', lastId)

    const { data, error } = await q
    if (error) { console.error(error); process.exit(1) }
    if (!data || data.length === 0) break

    for (const row of data) {
      scanned++
      const fixed = SOURCE_FIXED[row.source]
      let next: EventCategory
      if (fixed) {
        next = fixed                                     // single-category source: enforce
      } else if (KEYWORD_SOURCES.has(row.source)) {
        next = classifyEvent({ title: row.title, venueName: row.venue_name, source: row.source })
      } else {
        continue                                         // source-truth: never overwrite
      }
      if (row.category !== next) pending.push({ id: row.id, category: next })
    }

    lastId = data[data.length - 1].id
    if (data.length < PAGE) break
  }

  console.log(`Scanned ${scanned} rows; ${pending.length} need update.`)

  // Batch-update by id. Supabase JS doesn't have a single-shot bulk update,
  // so chunk and issue in parallel.
  for (let i = 0; i < pending.length; i += UPDATE_CHUNK) {
    const chunk = pending.slice(i, i + UPDATE_CHUNK)
    await Promise.all(
      chunk.map((r) => supabase.from('events').update({ category: r.category }).eq('id', r.id)),
    )
    process.stdout.write(`\r  Updated ${Math.min(i + UPDATE_CHUNK, pending.length)}/${pending.length}`)
  }
  if (pending.length > 0) process.stdout.write('\n')

  // Distribution summary — page-cursor because PostgREST caps a single
  // select at max_rows (1000 by default) and we may have many more.
  const dist: Record<string, number> = {}
  let cursor = ''
  while (true) {
    let q = supabase.from('events').select('id, category').order('id', { ascending: true }).limit(PAGE)
    if (cursor) q = q.gt('id', cursor)
    const { data } = await q
    if (!data || data.length === 0) break
    for (const r of data as { id: string; category: string | null }[]) {
      const k = r.category ?? '(null)'
      dist[k] = (dist[k] ?? 0) + 1
    }
    cursor = data[data.length - 1].id
    if (data.length < PAGE) break
  }
  console.log('\nCategory distribution after backfill:')
  for (const [k, v] of Object.entries(dist).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k.padEnd(11)} ${v}`)
  }
}

main()
