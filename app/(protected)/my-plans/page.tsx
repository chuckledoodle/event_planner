import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import MyPlansCalendar, { type MyPlanEvent } from '@/components/friends/my-plans-calendar'
import TicketPendingSection from './_components/ticket-pending-section'
import { isTicketed } from '@/lib/sources'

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
    admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null
  } | null
}

export default async function MyPlansPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: planData } = await supabase
    .from('event_interests')
    .select('status, event:events(id,title,date,venue_name,borough,external_url,source,admission_type)')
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
      admissionType: r.event!.admission_type,
      status: r.status as 'going' | 'interested',
    }))

  const now = Date.now()
  const ticketPending = myPlans.filter(
    e => e.status === 'interested' && isTicketed(e.admissionType) && new Date(e.date).getTime() >= now
  )

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-6">
      <h1 className="text-xl font-bold text-[#F2F2F5]">My Plans</h1>
      {ticketPending.length > 0 && <TicketPendingSection events={ticketPending} />}
      <MyPlansCalendar events={myPlans} />
    </main>
  )
}
