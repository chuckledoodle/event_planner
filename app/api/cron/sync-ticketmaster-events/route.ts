import { NextRequest, NextResponse } from 'next/server'
import { fetchTicketmasterEvents } from '@/lib/ticketmaster-events'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  console.log('[cron-tm] env check', {
    url_prefix: url.slice(0, 40),
    url_length: url.length,
    key_prefix: key.slice(0, 12),
    key_length: key.length,
  })

  try {
    const test = new URL(req.url).searchParams.get('test') === 'true'
    const events = await fetchTicketmasterEvents(process.env.TICKETMASTER_API_KEY!, test ? 1 : Infinity)
    const supabase = createAdminClient()

    const { data, error } = await supabase
      .from('events')
      .upsert(events, { onConflict: 'source,external_id' })
      .select('id')

    if (error) {
      console.error('[cron-tm] supabase upsert failed', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ synced: data?.length ?? 0 })
  } catch (err) {
    console.error('[cron-tm] threw', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
