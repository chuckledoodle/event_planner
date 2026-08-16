// Push notification for a new pending friendships row. Called from the
// on_friendships_notify Postgres trigger via pg_net.
// Vague body; tap deep-links to the requester's profile (via friendId).

import { createAdminClient } from '../_shared/supabase.ts'
import { sendPush } from '../_shared/push.ts'

Deno.serve(async (req) => {
  try {
    const { friendship_id } = await req.json() as { friendship_id: string }
    if (!friendship_id) return new Response('missing friendship_id', { status: 400 })

    const admin = createAdminClient()
    const { data: fr, error } = await admin
      .from('friendships')
      .select('id, requester_id, addressee_id, status')
      .eq('id', friendship_id)
      .maybeSingle()

    if (error || !fr || fr.status !== 'pending') {
      return new Response('ok', { status: 200 })
    }

    await sendPush({
      recipientUserId: fr.addressee_id,
      notificationType: 'friend_request',
      title: 'Our Atlas',
      body: 'You have a new friend request.',
      data: { type: 'friend_request', friendId: fr.requester_id },
      threadId: 'friend-requests',
    })

    return new Response('ok', { status: 200 })
  } catch (err) {
    console.error('[notify-friend-request] error', err)
    return new Response('ok', { status: 200 })
  }
})
