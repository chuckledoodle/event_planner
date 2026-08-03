import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import MyPlansCalendar, { type MyPlanEvent } from '@/components/friends/my-plans-calendar'

type PlanRow = {
  status: string
  event: {
    id: string
    title: string
    date: string
    venue_name: string | null
    borough: string | null
    external_url: string | null
    source: string
  } | null
}

export default async function MyPlansPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: planData } = await supabase
    .from('event_interests')
    .select('status, event:events(id,title,date,venue_name,borough,external_url,source)')
    .eq('user_id', user.id)
    .order('event(date)', { ascending: true })

  const myPlans: MyPlanEvent[] = ((planData as unknown as PlanRow[]) ?? [])
    .filter(r => r.event !== null)
    .map(r => ({
      eventId: r.event!.id,
      title: r.event!.title,
      date: r.event!.date,
      venueName: r.event!.venue_name,
      borough: r.event!.borough,
      externalUrl: r.event!.external_url,
      source: r.event!.source,
      status: r.status as 'going' | 'interested',
    }))

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-6">
      <h1 className="text-xl font-bold text-[#F2F2F5]">My Plans</h1>
      <MyPlansCalendar events={myPlans} />
    </main>
  )
}
