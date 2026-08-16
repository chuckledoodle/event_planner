// Generic Expo push dispatcher. Called by the notify-* Edge Functions.
//
// Expo's push API accepts up to 100 messages per request. For MVP we send
// per-user (usually 1-3 tokens per user), so batching isn't critical.
//
// Invalid tokens (DeviceNotRegistered / InvalidCredentials) get cleaned up
// so we don't keep retrying dead devices.

import { createAdminClient } from './supabase.ts'

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'

export type NotificationType = 'share' | 'friend_request' | 'rsvp'

export type PushPayload = {
  recipientUserId: string
  // Which category this push belongs to — used to gate against the
  // recipient's per-type notification_preferences row. Absence of a row
  // means enabled (opt-out model).
  notificationType: NotificationType
  title: string
  body: string
  // Payload made available in the client's notification response handler.
  // Used for deep linking — e.g. `{ type: 'share', eventId: '...' }`.
  data?: Record<string, unknown>
  // iOS: groups multiple pushes with same thread-id into a stack in
  // Notification Center. Keep short + stable per notification type.
  threadId?: string
}

type ExpoTicket = {
  status: 'ok' | 'error'
  id?: string
  message?: string
  details?: { error?: string }
}

export async function sendPush(payload: PushPayload): Promise<void> {
  const admin = createAdminClient()

  // Gate on the recipient's per-type preference. No row = enabled (default).
  const { data: pref } = await admin
    .from('notification_preferences')
    .select('enabled')
    .eq('user_id', payload.recipientUserId)
    .eq('notification_type', payload.notificationType)
    .maybeSingle()
  if (pref && !pref.enabled) return

  const { data: tokens } = await admin
    .from('notification_tokens')
    .select('id, token')
    .eq('user_id', payload.recipientUserId)

  if (!tokens || tokens.length === 0) return

  const messages = tokens.map((t: { id: string; token: string }) => ({
    to: t.token,
    sound: 'default',
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
    ...(payload.threadId ? { threadId: payload.threadId } : {}),
  }))

  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messages),
  })

  if (!res.ok) {
    console.error('[send-push] Expo API error:', res.status, await res.text())
    return
  }

  const body = (await res.json()) as { data?: ExpoTicket[] }
  const tickets = body.data ?? []

  const invalidTokenIds: string[] = []
  tickets.forEach((ticket, i) => {
    const err = ticket.details?.error
    if (
      ticket.status === 'error' &&
      (err === 'DeviceNotRegistered' || err === 'InvalidCredentials')
    ) {
      invalidTokenIds.push(tokens[i].id)
    }
  })

  if (invalidTokenIds.length > 0) {
    await admin.from('notification_tokens').delete().in('id', invalidTokenIds)
  }
}
