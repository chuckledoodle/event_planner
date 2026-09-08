// One address-book contact who isn't on Our Atlas, with an Invite button
// that mints a number-bound invite and opens Messages prefilled.

import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { InviteCandidate } from '@/lib/contact-matching';
import { rememberInvited } from '@/lib/contact-sync-state';
import { createPhoneInvite } from '@/lib/friend-discovery';
import { formatForDisplay } from '@/lib/phone';
import { composeInviteSms } from '@/lib/sms';

type Props = {
  myUserId: string;
  candidate: InviteCandidate;
  invited: boolean;
};

export default function ContactInviteRow({ myUserId, candidate, invited }: Props) {
  const [state, setState] = useState<'idle' | 'working' | 'invited' | 'error'>(invited ? 'invited' : 'idle');

  async function invite() {
    setState('working');
    const result = await createPhoneInvite(candidate.phoneSha256);
    if ('error' in result) return setState('error');
    const outcome = await composeInviteSms(candidate.e164, result.url);
    if (outcome === 'unavailable') return setState('error');
    if (outcome === 'cancelled') return setState('idle');
    await rememberInvited(myUserId, candidate.phoneSha256);
    setState('invited');
  }

  return (
    <View className="flex-row items-center justify-between rounded-xl border border-white/10 bg-[#0F1523] px-4 py-3">
      <View className="flex-1 pr-3">
        <Text className="text-sm text-[#F2F2F5]" numberOfLines={1}>{candidate.name}</Text>
        <Text className="mt-0.5 text-xs text-[#52525C]">{formatForDisplay(candidate.e164)}</Text>
      </View>
      {state === 'invited' ? (
        <Text className="text-xs font-medium text-[#8E8E98]">Invited</Text>
      ) : state === 'error' ? (
        <Pressable onPress={invite} className="active:opacity-70">
          <Text className="text-xs text-red-400">Failed — retry</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={invite}
          disabled={state === 'working'}
          className="rounded-lg border border-[#3B7DD8]/60 px-3 py-1.5 active:opacity-80 disabled:opacity-50">
          {state === 'working'
            ? <ActivityIndicator color="#3B7DD8" size="small" />
            : <Text className="text-xs font-semibold text-[#3B7DD8]">Invite</Text>}
        </Pressable>
      )}
    </View>
  );
}
