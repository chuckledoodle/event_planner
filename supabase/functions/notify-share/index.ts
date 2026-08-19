// Push notification for a new event_shares row. Called from the
// on_event_shares_notify Postgres trigger via pg_net.
// Body names the sender so the recipient knows who shared without opening
// the app; falls back to "A friend" if the name is missing. Deep-link data
// includes eventId so tap opens the specific event sheet.

import { createAdminClient } from '../_shared/supabase.ts'
import { sendPush } from '../_shared/push.ts'

Deno.serve(async (req) => {
  try {
    const { share_id } = await req.json() as { share_id: string }
    if (!share_id) return new Response('missing share_id', { status: 400 })

    const admin = createAdminClient()
    const { data: share, error } = await admin
      .from('event_shares')
      .select('id, recipient_id, event_id, sender:users!sender_id(name), event:events(id, title, date)')
      .eq('id', share_id)
      .maybeSingle()

    if (error || !share) {
      console.error('[notify-share] share not found', share_id, error)
      return new Response('ok', { status: 200 })
    }

    const senderName = (share.sender as { name?: string } | null)?.name?.trim()

    await sendPush({
      recipientUserId: share.recipient_id,
      notificationType: 'share',
      title: 'Our Atlas',
      body: senderName
        ? `${senderName} shared an event with you.`
        : 'A friend shared an event with you.',
      data: { type: 'share', eventId: share.event_id },
      threadId: 'shares',
    })

    return new Response('ok', { status: 200 })
  } catch (err) {
    console.error('[notify-share] error', err)
    return new Response('ok', { status: 200 })
  }
})
