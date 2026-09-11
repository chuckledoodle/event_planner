import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import FriendRow from './friend-row';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { supabase } from '@/lib/supabase';

export type PendingRequest = {
  id: string;
  requester: {
    id: string;
    name: string;
    profile_photo_url: string | null;
  };
};

type Props = {
  myUserId: string;
  requests: PendingRequest[];
  onChange: () => void;
};

export default function PendingRequests({ myUserId, requests, onChange }: Props) {
  const { bumpRefresh } = useEventSheet();
  // Optimistic: a tapped row leaves the list immediately; the write runs
  // behind it and the row comes back (with an alert) only if it fails.
  const [resolved, setResolved] = useState<Set<string>>(() => new Set());
  const visible = requests.filter((r) => !resolved.has(r.id));

  if (visible.length === 0) return null;

  async function resolve(id: string, action: 'accept' | 'decline') {
    setResolved((prev) => new Set(prev).add(id));
    const write =
      action === 'accept'
        ? supabase
            .from('friendships')
            .update({ status: 'accepted', accepted_at: new Date().toISOString() })
            .eq('id', id)
            .eq('addressee_id', myUserId)
        : supabase.from('friendships').delete().eq('id', id).eq('addressee_id', myUserId);
    const { error } = await write;
    if (error) {
      setResolved((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      Alert.alert("Couldn't update request", 'Check your connection and try again.');
      return;
    }
    onChange();
    // Bump so the Atlas map's friend feed refetches — otherwise the newly
    // accepted friend's RSVPs don't appear on the map until app relaunch.
    bumpRefresh();
  }

  return (
    <View>
      <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
        Friend requests ({visible.length})
      </Text>
      <View className="gap-2">
        {visible.map(({ id, requester }) => (
          <View
            key={id}
            className="flex-row items-center justify-between rounded-xl border border-[#3B7DD8]/20 bg-[#3B7DD8]/5 px-4 py-3">
            <View className="flex-1 pr-3">
              <FriendRow
                name={requester.name}
                profilePhotoUrl={requester.profile_photo_url}
              />
            </View>
            <View className="flex-row gap-2">
              <Pressable
                onPress={() => resolve(id, 'accept')}
                className="rounded-lg bg-[#3B7DD8] px-3 py-1.5 active:opacity-80">
                <Text className="text-xs font-semibold text-white">Accept</Text>
              </Pressable>
              <Pressable
                onPress={() => resolve(id, 'decline')}
                className="rounded-lg border border-white/10 px-3 py-1.5 active:opacity-70">
                <Text className="text-xs font-medium text-[#8E8E98]">Decline</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
