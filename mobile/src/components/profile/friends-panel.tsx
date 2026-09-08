// Friends management panel of the Profile screen. Find friends (contacts),
// share your profile, invite link, pending requests, accepted friends.
// Add-by-email was removed 2026-09-08 (enumeration affordance; see the
// contact-sync spec) -- email remains a passive match key in contact sync.

import { useRouter } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import FriendsList, { Friend } from '@/components/friends/friends-list';
import InviteLinkCard from '@/components/friends/invite-link-card';
import PendingRequests, { PendingRequest } from '@/components/friends/pending-requests';
import ProfileLinkCard from '@/components/profile/profile-link-card';
import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type AcceptedRow = {
  requester_id: string;
  addressee_id: string;
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null;
  addressee: { id: string; name: string; email: string; profile_photo_url: string | null } | null;
};

type PendingRow = {
  id: string;
  requester: { id: string; name: string; email: string; profile_photo_url: string | null } | null;
};

export default function FriendsPanel() {
  const { session } = useSession();
  const router = useRouter();
  const userId = session?.user.id;

  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<PendingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const [{ data: acceptedData }, { data: pendingData }] = await Promise.all([
      supabase
        .from('friendships')
        .select('requester_id, addressee_id, requester:users!requester_id(id,name,email,profile_photo_url), addressee:users!addressee_id(id,name,email,profile_photo_url)')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .eq('status', 'accepted'),
      supabase
        .from('friendships')
        .select('id, requester:users!requester_id(id,name,email,profile_photo_url)')
        .eq('addressee_id', userId)
        .eq('status', 'pending'),
    ]);

    setFriends(
      ((acceptedData as unknown as AcceptedRow[]) ?? [])
        .map((f) => (f.requester_id === userId ? f.addressee : f.requester))
        .filter((f): f is NonNullable<typeof f> => f !== null)
    );

    setPending(
      ((pendingData as unknown as PendingRow[]) ?? [])
        .filter((r) => r.requester !== null)
        .map((r) => ({ id: r.id, requester: r.requester! }))
    );
  }, [userId]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (!userId) return null;

  return (
    <ScrollView
      contentContainerClassName="px-6 pt-2 pb-12"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
      {/* Contacts are native-only, so skip the entry point on web rather
          than leaving a dead row behind. */}
      {Platform.OS === 'web' ? null : (
        <Pressable
          onPress={() => router.push('/find-friends')}
          className="mb-8 flex-row items-center gap-3 rounded-2xl border border-white/10 bg-[#0F1523] px-5 py-4 active:opacity-80">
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
        <Text className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
          Share your profile
        </Text>
        <Text className="mb-3 text-sm text-[#52525C]">Send the link, or let someone scan the code.</Text>
        <ProfileLinkCard myUserId={userId} />
      </View>

      <View className="mt-8">
        <Text className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
          Invite link
        </Text>
        <Text className="mb-3 text-sm text-[#52525C]">Anyone who opens it becomes your friend instantly.</Text>
        <InviteLinkCard myUserId={userId} />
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
