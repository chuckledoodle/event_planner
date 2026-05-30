'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import type { User } from '@/types/database'

type SearchState = {
  user?: User
  notFound?: boolean
  alreadyFriends?: boolean
  requestSent?: boolean
  error?: string
}

type ActionState = { error?: string; success?: boolean }

export async function searchUserByEmail(_prev: SearchState, formData: FormData): Promise<SearchState> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return { error: 'Not authenticated' }

  const email = (formData.get('email') as string).trim().toLowerCase()
  if (!email) return { error: 'Email is required' }
  if (email === me.email) return { error: "That's your own email" }

  const { data: found } = await supabase
    .from('users')
    .select('id, name, email, profile_photo_url, bio, created_at')
    .eq('email', email)
    .single()

  if (!found) return { notFound: true }

  const { data: friendship } = await supabase
    .from('friendships')
    .select('id, status')
    .or(`and(requester_id.eq.${me.id},addressee_id.eq.${found.id}),and(requester_id.eq.${found.id},addressee_id.eq.${me.id})`)
    .maybeSingle()

  if (friendship?.status === 'accepted') return { user: found as User, alreadyFriends: true }
  if (friendship?.status === 'pending') return { user: found as User, requestSent: true }

  return { user: found as User }
}

export async function sendFriendRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return { error: 'Not authenticated' }

  const addresseeId = formData.get('addressee_id') as string
  if (!addresseeId) return { error: 'Missing user' }

  const { error } = await supabase
    .from('friendships')
    .insert({ requester_id: me.id, addressee_id: addresseeId, status: 'pending' })

  if (error) return { error: error.message }

  revalidatePath('/friends')
  return { success: true }
}

export async function acceptFriendRequest(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return

  const friendshipId = formData.get('friendship_id') as string
  await supabase
    .from('friendships')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('id', friendshipId)
    .eq('addressee_id', me.id)

  revalidatePath('/friends')
}

export async function declineFriendRequest(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return

  const friendshipId = formData.get('friendship_id') as string
  await supabase
    .from('friendships')
    .delete()
    .eq('id', friendshipId)
    .eq('addressee_id', me.id)

  revalidatePath('/friends')
}

export async function generateInviteLink(): Promise<{ token?: string; error?: string }> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return { error: 'Not authenticated' }

  const { data: existing } = await supabase
    .from('invite_links')
    .select('token')
    .eq('user_id', me.id)
    .maybeSingle()

  if (existing) return { token: existing.token as string }

  const { data, error } = await supabase
    .from('invite_links')
    .insert({ user_id: me.id })
    .select('token')
    .single()

  if (error) return { error: error.message }
  return { token: data.token as string }
}

export async function toggleFofAllowlist(visibleUserId: string, grant: boolean): Promise<void> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return

  if (grant) {
    await supabase.from('fof_allowlist').upsert({ granting_user_id: me.id, visible_user_id: visibleUserId })
  } else {
    await supabase.from('fof_allowlist').delete().eq('granting_user_id', me.id).eq('visible_user_id', visibleUserId)
  }

  revalidatePath('/friends')
}

export async function fetchMyFriends(): Promise<Array<{ id: string; name: string; profile_photo_url: string | null }>> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  type Row = {
    requester_id: string
    addressee_id: string
    requester: { id: string; name: string; profile_photo_url: string | null } | null
    addressee: { id: string; name: string; profile_photo_url: string | null } | null
  }

  const { data } = await supabase
    .from('friendships')
    .select('requester_id, addressee_id, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .eq('status', 'accepted')

  return ((data as unknown as Row[]) ?? [])
    .map(f => (f.requester_id === user.id ? f.addressee : f.requester))
    .filter((f): f is NonNullable<typeof f> => f !== null)
}

export async function processInviteLink(token: string): Promise<ActionState & { alreadyFriends?: boolean }> {
  const supabase = await createClient()
  const { data: { user: me } } = await supabase.auth.getUser()
  if (!me) return { error: 'Not authenticated' }

  const { data: invite } = await supabase
    .from('invite_links')
    .select('user_id')
    .eq('token', token)
    .single()

  if (!invite) return { error: 'Invalid invite link' }
  if (invite.user_id === me.id) return { error: "You can't add yourself" }

  const { data: existing } = await supabase
    .from('friendships')
    .select('id, status')
    .or(`and(requester_id.eq.${me.id},addressee_id.eq.${invite.user_id}),and(requester_id.eq.${invite.user_id},addressee_id.eq.${me.id})`)
    .maybeSingle()

  if (existing?.status === 'accepted') return { alreadyFriends: true }

  if (existing) {
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) return { error: error.message }
  } else {
    const { error } = await supabase
      .from('friendships')
      .insert({ requester_id: me.id, addressee_id: invite.user_id, status: 'accepted' })
    if (error) return { error: error.message }
  }

  revalidatePath('/friends')
  return { success: true }
}
