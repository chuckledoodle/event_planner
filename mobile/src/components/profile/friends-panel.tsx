// Friends management panel of the Profile screen. Find from contacts, add
// by email, invite link, pending requests, accepted friends, block-list
// placeholder.

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';

import EmailSearch from '@/components/friends/email-search';
import FindFriendsFromContacts from '@/components/friends/find-friends-from-contacts';
import FriendsList, { Friend } from '@/components/friends/friends-list';
import InviteLinkCard from '@/components/friends/invite-link-card';
import PendingRequests, { PendingRequest } from '@/components/friends/pending-requests';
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
  const userId = session?.user.id;
  const email = session?.user.email ?? '';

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
      {/* Contacts are native-only, so skip the whole section (heading
          included) on web rather than leaving an empty header behind. */}
      {Platform.OS === 'web' ? null : (
        <View className="mb-8">
          <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
            Find friends from contacts
          </Text>
          <FindFriendsFromContacts myUserId={userId} onRequestSent={load} />
        </View>
      )}

      <View>
        <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
          Add friend by email
        </Text>
        <EmailSearch myUserId={userId} myEmail={email} onRequestSent={load} />
      </View>

      <View className="mt-8">
        <Text className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
          Invite link
        </Text>
        <Text className="mb-3 text-sm text-[#52525C]">Share with friends to connect instantly.</Text>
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
