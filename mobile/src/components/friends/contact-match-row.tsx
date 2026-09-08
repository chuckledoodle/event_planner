// One matched contact + its Add friend button. Sending a request is the
// same insert on friendships that email search does, so the notification
// trigger and the recipient's Pending list behave identically.

import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import FriendRow from './friend-row';

import type { ContactMatch } from '@/lib/contact-matching';
import { supabase } from '@/lib/supabase';

type Props = {
  myUserId: string;
  match: ContactMatch;
  onRequestSent?: () => void;
};

export default function ContactMatchRow({ myUserId, match, onRequestSent }: Props) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function sendRequest() {
    setState('sending');
    const { error } = await supabase
      .from('friendships')
      .insert({ requester_id: myUserId, addressee_id: match.id, status: 'pending' });
    if (error) return setState('error');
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
