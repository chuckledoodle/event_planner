import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NYC_BOROUGHS } from '@/lib/boroughs'
import { fetchEventbriteEvents, mapEventbriteToSupabase } from '@/lib/eventbrite'
import BoroughFilter from './_components/borough-filter'
import EventCard from './_components/event-card'
import CreateEventForm from './_components/create-event-form'

async function syncBorough(borough: string) {
  const events = await fetchEventbriteEvents(borough)
  if (!events.length) return

  const admin = createAdminClient()
  const ebIds = events.map((e) => e.id)

  const { data: existing } = await admin
    .from('events')
    .select('external_id')
    .eq('source', 'eventbrite')
    .in('external_id', ebIds)

  const existingIds = new Set(existing?.map((e) => e.external_id) ?? [])
  const toInsert = events
    .filter((e) => !existingIds.has(e.id))
    .map((e) => mapEventbriteToSupabase(e, borough))

  if (toInsert.length) {
    await admin.from('events').insert(toInsert)
  }
}

function parseBoroughs(param: string | string[] | undefined): string[] {
  if (!param) return []
  return Array.isArray(param) ? param : [param]
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ borough?: string | string[] }>
}) {
  const { borough: boroughParam } = await searchParams
  const boroughs = parseBoroughs(boroughParam)

  await Promise.all(boroughs.map(syncBorough))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let query = supabase
    .from('events')
    .select('*')
    .gte('date', new Date().toISOString())
    .order('date', { ascending: true })
    .limit(50)

  if (boroughs.length > 0) {
    query = query.in('borough', boroughs)
  }

  const { data: events } = await query

  const eventIds = events?.map((e) => e.id) ?? []
  const { data: interests } = eventIds.length > 0
    ? await supabase
        .from('event_interests')
        .select('event_id, status')
        .eq('user_id', user!.id)
        .in('event_id', eventIds)
    : { data: [] }

  const interestMap: Record<string, 'going' | 'interested'> = {}
  interests?.forEach((i) => { interestMap[i.event_id] = i.status })

  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Discover</h1>
        <CreateEventForm boroughs={NYC_BOROUGHS} />
      </div>
      <BoroughFilter boroughs={NYC_BOROUGHS} selected={boroughs} />
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {events?.length === 0 && (
          <p className="text-sm text-gray-500 col-span-full">
            No upcoming events{boroughs.length > 0 ? ` in ${boroughs.join(', ')}` : ''}.
          </p>
        )}
        {events?.map((event) => (
          <EventCard
            key={event.id}
            event={event}
            userInterest={interestMap[event.id] ?? null}
          />
        ))}
      </div>
    </main>
  )
}
