import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import EmailSearch from '@/components/friends/email-search'
import PendingRequests from '@/components/friends/pending-requests'
import FriendsList from '@/components/friends/friends-list'
import InviteLink from '@/components/friends/invite-link'

type FriendshipRow = {
  id: string
  requester_id: string
  addressee_id: string
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null
  addressee: { id: string; name: string; email: string; profile_photo_url: string | null } | null
}

type PendingRow = {
  id: string
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null
}

export default async function FriendsListPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: acceptedData }, { data: pendingData }] = await Promise.all([
    supabase
      .from('friendships')
      .select('id, requester_id, addressee_id, requester:users!requester_id(id,name,email,profile_photo_url), addressee:users!addressee_id(id,name,email,profile_photo_url)')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .eq('status', 'accepted'),
    supabase
      .from('friendships')
      .select('id, requester:users!requester_id(id,name,email,profile_photo_url)')
      .eq('addressee_id', user.id)
      .eq('status', 'pending'),
  ])

  const friends = ((acceptedData as unknown as FriendshipRow[]) ?? []).map((f) => ({
    ...(f.requester_id === user.id ? f.addressee! : f.requester!),
  }))

  const pendingRequests = ((pendingData as unknown as PendingRow[]) ?? [])
    .filter((r) => r.requester !== null)
    .map((r) => ({ id: r.id, requester: r.requester! }))

  return (
    <main className="mx-auto max-w-lg px-6 py-10 space-y-6">
      <h1 className="text-xl font-bold text-[#F2F2F5]">Friends List</h1>

      <div className="space-y-10">
        <section>
          <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-3">Add by email</h2>
          <EmailSearch />
        </section>

        <section>
          <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-2">Invite link</h2>
          <p className="text-sm text-[#52525C] mb-3">Share with friends to connect instantly.</p>
          <InviteLink />
        </section>

        {pendingRequests.length > 0 && <PendingRequests requests={pendingRequests} />}

        <section>
          <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-2">
            Your friends ({friends.length})
          </h2>
          <p className="text-xs text-[#52525C] mb-3">
            Toggle <span className="text-[#8E8E98] font-medium">Share</span> to let a friend see your network&apos;s activity.
          </p>
          <FriendsList friends={friends} />
        </section>

        <section className="border-t border-white/8 pt-6">
          <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1">Block list</h2>
          <p className="text-xs text-[#52525C] mb-4">Blocked users cannot find you or see your activity.</p>
          <p className="text-sm text-[#52525C] text-center py-6 rounded-xl border border-white/6 bg-white/[0.02]">
            No blocked users.
          </p>
        </section>
      </div>
    </main>
  )
}
