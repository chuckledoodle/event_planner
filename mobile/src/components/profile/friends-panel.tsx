// Friends management panel of the Profile screen. Find friends (contacts),
// share your profile, pending requests, accepted friends.
// Removed 2026-09-08: add-by-email (enumeration affordance; email remains a
// passive match key in contact sync) and the generic instant-connect invite
// link card (one link to share is enough; /invite/<token> still redeems
// links already out there, and number-bound invites live in Find Friends).

import { ChevronRight, Users } from 'lucide-react-native';
import { useCallback, useEffect, useId, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import FindFriendsView from '@/components/friends/find-friends-view';
import FriendsList, { Friend } from '@/components/friends/friends-list';
import PendingRequests, { PendingRequest } from '@/components/friends/pending-requests';
import ProfileLinkCard from '@/components/profile/profile-link-card';
import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type AcceptedRow = {
  requester_id: string;
  addressee_id: string;
  requester: { id: string; name: string; profile_photo_url: string | null } | null;
  addressee: { id: string; name: string; profile_photo_url: string | null } | null;
};

type PendingRow = {
  id: string;
  requester: { id: string; name: string; profile_photo_url: string | null } | null;
};

type Props = {
  /** Switch the Profile screen to the Settings tab (verify-number nudge). */
  onOpenSettings: () => void;
};

export default function FriendsPanel({ onOpenSettings }: Props) {
  const { session, profile } = useSession();
  const userId = session?.user.id;
  // Find Friends renders in place of the panel rather than as a route, so
  // "back" is local and the Profile tab keeps its state.
  const [view, setView] = useState<'panel' | 'find'>('panel');

  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<PendingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const [{ data: acceptedData }, { data: pendingData }] = await Promise.all([
      supabase
        .from('friendships')
        .select('requester_id, addressee_id, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .eq('status', 'accepted'),
      supabase
        .from('friendships')
        .select('id, requester:users!requester_id(id,name,profile_photo_url)')
        .eq('addressee_id', userId)
        .eq('status', 'pending'),
    ]);

    // Keyed by user id: a pair can only have one row now, but rows that
    // pre-date the unique index (prod) may still be duplicated.
    const byUser = new Map<string, Friend>();
    for (const f of (acceptedData as unknown as AcceptedRow[]) ?? []) {
      const other = f.requester_id === userId ? f.addressee : f.requester;
      if (other && !byUser.has(other.id)) byUser.set(other.id, other);
    }
    setFriends([...byUser.values()]);

    const byRequester = new Map<string, PendingRequest>();
    for (const r of (pendingData as unknown as PendingRow[]) ?? []) {
      if (r.requester && !byRequester.has(r.requester.id)) byRequester.set(r.requester.id, { id: r.id, requester: r.requester });
    }
    setPending([...byRequester.values()]
    );
  }, [userId]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  // Live: any friendships row that touches me (a request arriving, an accept
  // from the other side) refetches the panel. The tab badge already did this;
  // the panel itself only refetched on mount or pull-to-refresh, so a request
  // could land while the user was looking straight at the list (2026-09-13).
  const channelId = useId();
  useEffect(() => {
    if (!userId) return;
    const onChange = () => { load(); };
    const channels = [
      supabase
        .channel(`friends-panel-req${channelId}:${userId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `requester_id=eq.${userId}` }, onChange)
        .subscribe(),
      supabase
        .channel(`friends-panel-add${channelId}:${userId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `addressee_id=eq.${userId}` }, onChange)
        .subscribe(),
    ];
    return () => { channels.forEach((c) => supabase.removeChannel(c)); };
  }, [userId, load, channelId]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (!userId) return null;

  if (view === 'find') {
    return (
      <FindFriendsView
        userId={userId}
        myEmail={session?.user.email ?? null}
        onBack={() => { setView('panel'); load(); }}
        onGoToSettings={onOpenSettings}
      />
    );
  }

  return (
    <ScrollView
      contentContainerClassName="px-6 pt-2 pb-12"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
      {/* One "Add friends" hub, the shape every social app uses: contacts,
          a shareable link, a QR code for in-person. */}
      <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
        Add friends
      </Text>

      {/* Contacts are native-only, so skip the entry point on web rather
          than leaving a dead row behind. */}
      {Platform.OS === 'web' ? null : (
        <Pressable
          onPress={() => setView('find')}
          className="mb-3 flex-row items-center gap-3 rounded-2xl border border-white/10 bg-[#0F1523] px-5 py-4 active:opacity-80">
          <View className="h-9 w-9 items-center justify-center rounded-full bg-[#3B7DD8]/15">
            <Users size={18} color="#3B7DD8" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-[#F2F2F5]">Find friends from contacts</Text>
            <Text className="mt-0.5 text-xs text-[#8E8E98]">See who you know on Our Atlas and invite the rest.</Text>
          </View>
          <ChevronRight size={18} color="#52525C" />
        </Pressable>
      )}

      <View>
        <ProfileLinkCard myName={profile?.name ?? 'Me'} />
        <Text className="mt-2 text-xs text-[#52525C]">
          Your link works anywhere — group chats, email. Or have a friend scan the code in person.
        </Text>
      </View>

      {loading ? (
        <View className="mt-8 items-center py-6">
          <ActivityIndicator color="#8E8E98" />
        </View>
      ) : (
        <>
          {pending.length > 0 ? (
            <View className="mt-8">
              <PendingRequests myUserId={userId} requests={pending} onChange={load} />
            </View>
          ) : null}

          <View className="mt-8">
            <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
              Your friends ({friends.length})
            </Text>
            <FriendsList friends={friends} />
          </View>
        </>
      )}
    </ScrollView>
  );
}
