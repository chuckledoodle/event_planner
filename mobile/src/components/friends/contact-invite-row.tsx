// One address-book contact who isn't on Our Atlas, with an Invite button
// that mints a number-bound invite and opens Messages prefilled. A card
// with several numbers asks which one first (mobile-labelled is listed
// first); the invite is bound to the number chosen.

import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';

import type { InviteCandidate, InvitePhone } from '@/lib/contact-matching';
import { rememberInvited } from '@/lib/contact-sync-state';
import { createPhoneInvite } from '@/lib/friend-discovery';
import { formatForDisplay } from '@/lib/phone';
import { composeInviteSms } from '@/lib/sms';

type Props = {
  myUserId: string;
  candidate: InviteCandidate;
  invited: boolean;
};

// iOS hands back raw labels like "_$!<Mobile>!$_" when unlocalized.
function prettyLabel(label: string | null): string {
  const clean = (label ?? '').replace(/^_\$!<|>!\$_$/g, '').trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Other';
}

export default function ContactInviteRow({ myUserId, candidate, invited }: Props) {
  const [state, setState] = useState<'idle' | 'working' | 'invited' | 'error'>(invited ? 'invited' : 'idle');
  // `?? []`: a scan cached by an older build has no `phones`.
  const phones = (candidate.phones ?? []).length > 0
    ? candidate.phones
    : [{ e164: candidate.e164, phoneSha256: candidate.phoneSha256, label: null }];
  const primary = phones[0];

  function invite() {
    if (phones.length > 1) {
      Alert.alert('Which number?', `${candidate.name} has ${phones.length} numbers on their card.`, [
        ...phones.map((p) => ({ text: `${prettyLabel(p.label)} · ${formatForDisplay(p.e164)}`, onPress: () => run(p) })),
        { text: 'Cancel', style: 'cancel' as const },
      ]);
      return;
    }
    run(primary);
  }

  async function run(phone: InvitePhone) {
    setState('working');
    const result = await createPhoneInvite(phone.phoneSha256);
    if ('error' in result) return setState('error');
    const outcome = await composeInviteSms(phone.e164, result.url);
    if (outcome === 'unavailable') return setState('error');
    if (outcome === 'cancelled') return setState('idle');
    await rememberInvited(myUserId, phone.phoneSha256);
    setState('invited');
  }

  return (
    <View className="flex-row items-center justify-between rounded-xl border border-white/10 bg-[#0F1523] px-4 py-3">
      <View className="flex-1 pr-3">
        <Text className="text-sm text-[#F2F2F5]" numberOfLines={1}>{candidate.name}</Text>
        <Text className="mt-0.5 text-xs text-[#52525C]">
          {formatForDisplay(primary.e164)}{phones.length > 1 ? ` · +${phones.length - 1} more` : ''}
        </Text>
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
