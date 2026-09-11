// One matched contact + its Add friend button. Goes through
// sendFriendRequest so an existing pair (they already asked, or you did
// from their profile link) is reported instead of duplicated.

import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import FriendRow from './friend-row';

import type { ContactMatch } from '@/lib/contact-matching';
import { sendFriendRequest } from '@/lib/friend-requests';

type Props = {
  myUserId: string;
  match: ContactMatch;
  onRequestSent?: () => void;
};

export default function ContactMatchRow({ myUserId, match, onRequestSent }: Props) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'friends' | 'error'>('idle');

  async function sendRequest() {
    setState('sending');
    const result = await sendFriendRequest(myUserId, match.id);
    if (result.status === 'error') return setState('error');
    if (result.status === 'already_friends') return setState('friends');
    // 'received' means they already asked us; the request shows up in
    // Pending on this same panel, so "sent" is close enough here.
    setState('sent');
    onRequestSent?.();
  }

  return (
    <View className="flex-row items-center justify-between rounded-xl border border-white/10 bg-[#0F1523] px-4 py-3">
      <View className="flex-1">
        <FriendRow name={match.name} profilePhotoUrl={match.profile_photo_url} />
      </View>
      <View className="pl-3">
        {state === 'sent' ? (
          <Text className="text-xs font-medium text-emerald-400">Request sent!</Text>
        ) : state === 'friends' ? (
          <Text className="text-xs font-medium text-[#8E8E98]">Already friends</Text>
        ) : state === 'error' ? (
          <Pressable onPress={sendRequest} className="active:opacity-70">
            <Text className="text-xs text-red-400">Failed — retry</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={sendRequest}
            disabled={state === 'sending'}
            className="rounded-lg bg-[#3B7DD8] px-3 py-1.5 active:opacity-80 disabled:opacity-50">
            {state === 'sending'
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text className="text-xs font-semibold text-white">Add friend</Text>}
          </Pressable>
        )}
      </View>
    </View>
  );
}
