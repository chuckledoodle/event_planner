import type { createClient } from '@/lib/supabase/server'
import type { createAdminClient } from '@/lib/supabase/admin'

type FriendshipRow = {
  requester_id: string
  addressee_id: string
}

export async function getFriendAndFofUserIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<{ friendIds: string[]; fofIds: string[] }> {
  const { data: friendshipData } = await supabase
    .from('friendships')
    .select('requester_id, addressee_id')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .eq('status', 'accepted')

  const friendIds = ((friendshipData as unknown as FriendshipRow[]) ?? [])
    .map(f => f.requester_id === userId ? f.addressee_id : f.requester_id)

  if (friendIds.length === 0) return { friendIds: [], fofIds: [] }

  const { data: bridgingFriendsData } = await supabase
    .from('users')
    .select('id')
    .in('id', friendIds)
    .eq('is_bridge', true)

  const bridgingFriendIds = (bridgingFriendsData ?? []).map(u => u.id as string)

  if (bridgingFriendIds.length === 0) return { friendIds, fofIds: [] }

  // Admin client needed: current user isn't party to these friendships, so RLS would hide them
  const { data: fofFriendships } = await admin
    .from('friendships')
    .select('requester_id, addressee_id')
    .or(`requester_id.in.(${bridgingFriendIds.join(',')}),addressee_id.in.(${bridgingFriendIds.join(',')})`)
    .eq('status', 'accepted')

  const fofUserIds = new Set<string>()
  for (const f of (fofFriendships as unknown as FriendshipRow[]) ?? []) {
    const fofId = bridgingFriendIds.includes(f.requester_id) ? f.addressee_id : f.requester_id
    if (fofId !== userId && !friendIds.includes(fofId)) fofUserIds.add(fofId)
  }

  return { friendIds, fofIds: [...fofUserIds] }
}
