// "Find friends from contacts" flow: explainer -> OS permission -> on-device
// scan -> matches with Add friend, and an invite-link fallback for everyone
// else. Native only; the .web.tsx sibling renders nothing, which also keeps
// expo-contacts out of the web bundle entirely.

import { PermissionStatus } from 'expo-contacts';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import ContactMatchRow from './contact-match-row';
import ContactsPermissionGate from './contacts-permission-gate';
import InviteLinkCard from './invite-link-card';

import {
  getContactsPermission,
  requestContactsPermission,
  scanContactsForFriends,
  type ContactScan,
} from '@/lib/contact-matching';

type Props = {
  myUserId: string;
  /** Called after a friend request is sent, so the parent can reload. */
  onRequestSent?: () => void;
};

type Phase =
  | { kind: 'gate'; blocked: boolean }
  | { kind: 'scanning' }
  | { kind: 'done'; scan: ContactScan }
  | { kind: 'error'; msg: string };

export default function FindFriendsFromContacts({ myUserId, onRequestSent }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: 'gate', blocked: false });

  // A prior denial can't be re-prompted -- iOS only shows the system dialog
  // once -- so detect it up front and point at Settings instead of a Continue
  // button that would silently do nothing. An already-granted permission
  // still starts on the explainer: Continue then resolves without a prompt,
  // and reading the address book stays an explicit action either way.
  useEffect(() => {
    let cancelled = false;
    getContactsPermission().then(({ status }) => {
      if (cancelled) return;
      if (status === PermissionStatus.DENIED) setPhase({ kind: 'gate', blocked: true });
    });
    return () => { cancelled = true; };
  }, []);

  const runScan = useCallback(async () => {
    setPhase({ kind: 'scanning' });
    try {
      const scan = await scanContactsForFriends();
      setPhase({ kind: 'done', scan });
    } catch (e: unknown) {
      const err = e as { message?: string };
      setPhase({ kind: 'error', msg: err.message ?? 'Could not read your contacts' });
    }
  }, []);

  const handleContinue = useCallback(async () => {
    const granted = await requestContactsPermission();
    if (!granted) return setPhase({ kind: 'gate', blocked: true });
    await runScan();
  }, [runScan]);

  if (phase.kind === 'gate') {
    return <ContactsPermissionGate blocked={phase.blocked} onContinue={handleContinue} />;
  }

  if (phase.kind === 'scanning') {
    return (
      <View className="items-center rounded-2xl border border-white/10 bg-[#0F1523] py-8">
        <ActivityIndicator color="#8E8E98" />
        <Text className="mt-3 text-sm text-[#8E8E98]">Checking your contacts…</Text>
      </View>
    );
  }

  if (phase.kind === 'error') {
    return (
      <View className="rounded-2xl border border-white/10 bg-[#0F1523] p-5">
        <Text className="text-sm text-red-400">{phase.msg}</Text>
        <Pressable
          onPress={runScan}
          className="mt-3 items-center rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 active:opacity-70">
          <Text className="text-sm text-[#F2F2F5]">Try again</Text>
        </Pressable>
      </View>
    );
  }

  const { matches, scannedIdentifiers, limitedAccess } = phase.scan;

  return (
    <View className="gap-4">
      {limitedAccess ? (
        <Text className="text-xs leading-relaxed text-[#8E8E98]">
          You’ve shared only selected contacts with Our Atlas. Pick more in Settings → Our
          Atlas → Contacts to widen the search.
        </Text>
      ) : null}
      {matches.length > 0 ? (
        <View className="gap-2">
          <Text className="text-sm text-[#8E8E98]">
            {matches.length === 1
              ? '1 person you know is on Our Atlas'
              : `${matches.length} people you know are on Our Atlas`}
          </Text>
          {matches.map((match) => (
            <ContactMatchRow
              key={match.id}
              myUserId={myUserId}
              match={match}
              onRequestSent={onRequestSent}
            />
          ))}
        </View>
      ) : (
        <View className="rounded-2xl border border-white/10 bg-[#0F1523] p-5">
          <Text className="text-sm text-[#F2F2F5]">No one from your contacts yet</Text>
          <Text className="mt-2 text-xs leading-relaxed text-[#8E8E98]">
            We checked {scannedIdentifiers}{' '}
            {scannedIdentifiers === 1 ? 'contact detail' : 'contact details'}. Nobody matched a
            discoverable Our Atlas account — invite someone below.
          </Text>
        </View>
      )}

      <View>
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
          Invite everyone else
        </Text>
        <InviteLinkCard myUserId={myUserId} />
      </View>

      <Pressable onPress={runScan} className="items-center py-1 active:opacity-70">
        <Text className="text-xs text-[#52525C]">Check again</Text>
      </Pressable>
    </View>
  );
}
