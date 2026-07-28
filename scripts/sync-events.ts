/**
 * Sync events from Ticketmaster + NYC.gov into the Supabase project
 * pointed at by .env.local. Mirrors the daily Vercel cron logic without
 * needing the Next.js server running.
 *
 * Usage: npm run sync:events
 */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { createClient } from '@supabase/supabase-js'
import { fetchTicketmasterEvents } from '@/lib/ticketmaster-events'
import { fetchNycEvents } from '@/lib/nyc-events'

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const supabase = createClient(url, key)

  console.log(`Target: ${url}\n`)

  const t0 = Date.now()
  console.log('Fetching Ticketmaster events...')
  const tm = await fetchTicketmasterEvents(process.env.TICKETMASTER_API_KEY!)
  console.log(`  ${tm.length} events fetched in ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  const { data: tmData, error: tmErr } = await supabase
    .from('events')
    .upsert(tm, { onConflict: 'source,external_id' })
    .select('id')
  if (tmErr) { console.error(tmErr); process.exit(1) }
  console.log(`  Upserted ${tmData?.length ?? 0} rows`)

  const t1 = Date.now()
  console.log('\nFetching NYC.gov events...')
  const nyc = await fetchNycEvents(process.env.NYC_GOV_API_KEY!)
  console.log(`  ${nyc.length} events fetched in ${((Date.now() - t1) / 1000).toFixed(1)}s`)
  const { data: nycData, error: nycErr } = await supabase
    .from('events')
    .upsert(nyc, { onConflict: 'source,external_id' })
    .select('id')
  if (nycErr) { console.error(nycErr); process.exit(1) }
  console.log(`  Upserted ${nycData?.length ?? 0} rows`)

  console.log(`\nTotal: ${((Date.now() - t0) / 1000).toFixed(1)}s`)
}

main()
