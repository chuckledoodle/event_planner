import { NextRequest, NextResponse } from 'next/server'
import { fetchTicketmasterEvents } from '@/lib/ticketmaster-events'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const test = new URL(req.url).searchParams.get('test') === 'true'
    const events = await fetchTicketmasterEvents(process.env.TICKETMASTER_API_KEY!, test ? 1 : Infinity)
    const supabase = createAdminClient()

    const { data, error } = await supabase
      .from('events')
      .upsert(events, { onConflict: 'source,external_id' })
      .select('id')

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    return NextResponse.json({ synced: data?.length ?? 0 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
