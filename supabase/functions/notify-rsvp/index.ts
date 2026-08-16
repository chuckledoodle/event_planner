// Push notification for a new event_interests row on an event I created.
// Called from the on_event_interests_notify Postgres trigger via pg_net.
// The trigger already skips self-RSVPs and events with no creator.

import { sendPush } from '../_shared/push.ts'

Deno.serve(async (req) => {
  try {
    const { event_id, creator_id } = await req.json() as {
      event_id: string
      rsvp_user_id: string
      creator_id: string
    }
    if (!event_id || !creator_id) return new Response('missing fields', { status: 400 })

    await sendPush({
      recipientUserId: creator_id,
      notificationType: 'rsvp',
      title: 'Our Atlas',
      body: 'A friend RSVP’d to your event.',
      data: { type: 'rsvp', eventId: event_id },
      threadId: 'rsvps',
    })

    return new Response('ok', { status: 200 })
  } catch (err) {
    console.error('[notify-rsvp] error', err)
    return new Response('ok', { status: 200 })
  }
})
