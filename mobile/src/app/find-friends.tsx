// Find Friends: contact sync results in three sections -- new since last
// sync, on Our Atlas, not on Our Atlas (invite). Native only; the web build
// gets a pointer to the iOS app. Spec: docs/specs/contact-sync-and-friend-discovery.md
//
// Sync runs on open when it has never run or the last run is >24h old, and
// on pull-to-refresh. "New since last sync" is a local diff against the ids
// remembered from the previous run (lib/contact-sync-state).

import { PermissionStatus } from 'expo-contacts';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  SectionList,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ContactInviteRow from '@/components/friends/contact-invite-row';
import ContactMatchRow from '@/components/friends/contact-match-row';
import ContactsPermissionGate from '@/components/friends/contacts-permission-gate';
import { useSession } from '@/lib/auth';
import {
  getContactsPermission,
  requestContactsPermission,
  scanContactsForFriends,
  type ContactMatch,
  type ContactScan,
  type InviteCandidate,
} from '@/lib/contact-matching';
import { getInvitedHashes, getPreviousMatchIds, rememberMatchIds } from '@/lib/contact-sync-state';
import { getLastContactSync } from '@/lib/friend-discovery';
import { getVerifiedPhone } from '@/lib/phone-verification';

const AUTO_SYNC_AFTER_MS = 24 * 60 * 60 * 1000;

type Phase =
  | { kind: 'checking' }
  | { kind: 'gate'; blocked: boolean }
  | { kind: 'idle'; lastSync: Date | null }
  | { kind: 'scanning' }
  | { kind: 'done'; scan: ContactScan; newIds: Set<string>; invited: Set<string> }
  | { kind: 'error'; msg: string };

type Row = { type: 'match'; match: ContactMatch } | { type: 'invite'; candidate: InviteCandidate };
type Section = { title: string; data: Row[] };

export default function FindFriendsScreen() {
  const router = useRouter();
  const { session } = useSession();
  const userId = session?.user.id;
  const myEmail = session?.user.email ?? null;
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' });
  const [hasPhone, setHasPhone] = useState<boolean | null>(null);
  const [query, setQuery] = useState('');

  const runScan = useCallback(async () => {
    if (!userId) return;
    setPhase({ kind: 'scanning' });
    try {
      const ownPhone = await getVerifiedPhone(userId);
      setHasPhone(Boolean(ownPhone));
      const [scan, previous, invited] = await Promise.all([
        scanContactsForFriends({ e164: ownPhone, email: myEmail }),
        getPreviousMatchIds(userId),
        getInvitedHashes(userId),
      ]);
      const ids = scan.matches.map((m) => m.id);
      const newIds = new Set(previous ? ids.filter((id) => !previous.has(id)) : []);
      await rememberMatchIds(userId, ids);
      setPhase({ kind: 'done', scan, newIds, invited });
    } catch (e: unknown) {
      const err = e as { message?: string };
      setPhase({ kind: 'error', msg: err.message ?? 'Could not read your contacts' });
    }
  }, [userId, myEmail]);

  // Permission first; then auto-sync if stale.
  useEffect(() => {
    if (!userId || Platform.OS === 'web') return;
    let cancelled = false;
    (async () => {
      const { status } = await getContactsPermission();
      if (cancelled) return;
      if (status === PermissionStatus.DENIED) return setPhase({ kind: 'gate', blocked: true });
      if (status !== PermissionStatus.GRANTED) return setPhase({ kind: 'gate', blocked: false });
      const last = await getLastContactSync(userId);
      if (cancelled) return;
      if (!last || Date.now() - last.getTime() > AUTO_SYNC_AFTER_MS) runScan();
      else setPhase({ kind: 'idle', lastSync: last });
    })();
    return () => { cancelled = true; };
  }, [userId, runScan]);

  const handleContinue = useCallback(async () => {
    const granted = await requestContactsPermission();
    if (!granted) return setPhase({ kind: 'gate', blocked: true });
    await runScan();
  }, [runScan]);

  const sections = useMemo<Section[]>(() => {
    if (phase.kind !== 'done') return [];
    const q = query.trim().toLowerCase();
    const { matches, invitable } = phase.scan;
    const filterMatch = (m: ContactMatch) =>
      !q || m.name.toLowerCase().includes(q) || m.contactNames.some((n) => n.toLowerCase().includes(q));
    const filterInvite = (c: InviteCandidate) => !q || c.name.toLowerCase().includes(q);
    const fresh = matches.filter((m) => phase.newIds.has(m.id) && filterMatch(m));
    const rest = matches.filter((m) => !phase.newIds.has(m.id) && filterMatch(m));
    const out: Section[] = [];
    if (fresh.length) out.push({ title: 'New since last sync', data: fresh.map((match) => ({ type: 'match', match })) });
    if (rest.length) out.push({ title: 'On Our Atlas', data: rest.map((match) => ({ type: 'match', match })) });
    const inv = invitable.filter(filterInvite);
    if (inv.length) out.push({ title: 'Not on Our Atlas', data: inv.map((candidate) => ({ type: 'invite', candidate })) });
    return out;
  }, [phase, query]);

  if (!userId) return null;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <View className="flex-row items-center gap-2 px-4 pb-2 pt-2">
        <Pressable onPress={() => router.back()} hitSlop={10} className="p-1">
          <ChevronLeft size={22} color="#F2F2F5" />
        </Pressable>
        <Text className="text-lg font-semibold text-[#F2F2F5]">Find friends</Text>
      </View>

      {Platform.OS === 'web' ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-center text-sm text-[#8E8E98]">Contact sync is available in the iOS app.</Text>
        </View>
      ) : phase.kind === 'checking' || phase.kind === 'scanning' ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#8E8E98" />
          {phase.kind === 'scanning' ? <Text className="mt-3 text-sm text-[#8E8E98]">Checking your contacts…</Text> : null}
        </View>
      ) : phase.kind === 'gate' ? (
        <View className="px-6 pt-4">
          <ContactsPermissionGate blocked={phase.blocked} onContinue={handleContinue} />
        </View>
      ) : phase.kind === 'error' ? (
        <View className="px-6 pt-4">
          <Text className="text-sm text-red-400">{phase.msg}</Text>
          <Pressable onPress={runScan} className="mt-3 items-center rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 active:opacity-70">
            <Text className="text-sm text-[#F2F2F5]">Try again</Text>
          </Pressable>
        </View>
      ) : phase.kind === 'idle' ? (
        <View className="px-6 pt-4">
          <Text className="text-sm text-[#8E8E98]">Last synced {phase.lastSync ? relative(phase.lastSync) : 'never'}.</Text>
          <Pressable onPress={runScan} className="mt-3 items-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
            <Text className="text-sm font-semibold text-white">Sync contacts</Text>
          </Pressable>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(row) => (row.type === 'match' ? `m:${row.match.id}` : `i:${row.candidate.phoneSha256}`)}
          stickySectionHeadersEnabled={false}
          contentContainerClassName="px-6 pb-12"
          refreshControl={<RefreshControl refreshing={false} onRefresh={runScan} tintColor="#8E8E98" />}
          ListHeaderComponent={
            <View className="gap-3 pb-3">
              {hasPhone === false ? <VerifyNudge matchCount={phase.scan.matches.length} onPress={() => router.push({ pathname: '/(app)/profile', params: { tab: 'settings' } })} /> : null}
              {phase.scan.limitedAccess ? (
                <Text className="text-xs leading-relaxed text-[#8E8E98]">
                  You’ve shared only selected contacts. Pick more in Settings → Our Atlas → Contacts to widen the search.
                </Text>
              ) : null}
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search contacts"
                placeholderTextColor="#52525C"
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-[16px] text-[#F2F2F5]"
              />
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-[#52525C]">{section.title}</Text>
          )}
          renderItem={({ item }) =>
            item.type === 'match' ? (
              <View className="mb-2">
                <ContactMatchRow myUserId={userId} match={item.match} />
              </View>
            ) : (
              <View className="mb-2">
                <ContactInviteRow myUserId={userId} candidate={item.candidate} invited={phase.invited.has(item.candidate.phoneSha256)} />
              </View>
            )
          }
          ListEmptyComponent={
            <Text className="pt-6 text-center text-sm text-[#52525C]">
              {query ? 'No contacts match that search.' : 'No contacts with a phone number or email found.'}
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

function VerifyNudge({ matchCount, onPress }: { matchCount: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} className="rounded-xl border border-[#3B7DD8]/40 bg-[#3B7DD8]/10 px-4 py-3 active:opacity-80">
      <Text className="text-sm text-[#F2F2F5]">
        {matchCount === 1 ? '1 friend found' : `${matchCount} friends found`} — add your number so friends can find you too.
      </Text>
      <Text className="mt-1 text-xs text-[#3B7DD8]">Add number in Settings</Text>
    </Pressable>
  );
}

function relative(d: Date): string {
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}
