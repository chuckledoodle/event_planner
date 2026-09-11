// Find Friends: contact sync results in three sections -- new since last
// sync, on Our Atlas, not on Our Atlas (invite). Rendered INSIDE the
// Friends tab (not a route) so "back" is just returning to the panel and
// tab state survives. Spec: docs/specs/contact-sync-and-friend-discovery.md
//
// The last result is cached on-device (lib/contact-sync-state) and shown
// immediately on reopen; a fresh sync runs when there is no cache, when the
// cache is older than a day, or on pull-to-refresh / "Sync now".
// "New since last sync" is a local diff against the ids from the run
// before this one.

import { PermissionStatus } from 'expo-contacts';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, Text, TextInput, View } from 'react-native';

import ContactInviteRow from './contact-invite-row';
import ContactMatchRow from './contact-match-row';
import ContactsPermissionGate from './contacts-permission-gate';

import {
  getContactsPermission,
  requestContactsPermission,
  scanContactsForFriends,
  type ContactMatch,
  type ContactScan,
  type InviteCandidate,
} from '@/lib/contact-matching';
import {
  getCachedScan,
  getInvitedHashes,
  getPreviousMatchIds,
  rememberMatchIds,
  setCachedScan,
} from '@/lib/contact-sync-state';
import { getVerifiedPhone } from '@/lib/phone-verification';

const AUTO_SYNC_AFTER_MS = 24 * 60 * 60 * 1000;
// The "not on Our Atlas" list is the whole address book; show a slice and
// let search or "Show more" widen it.
const INVITE_PREVIEW = 8;
const INVITE_PAGE = 50;

type Props = {
  userId: string;
  myEmail: string | null;
  onBack: () => void;
  onGoToSettings: () => void;
};

type Phase =
  | { kind: 'checking' }
  | { kind: 'gate'; blocked: boolean }
  | { kind: 'scanning' }
  | { kind: 'done'; scan: ContactScan; newIds: Set<string>; invited: Set<string>; syncedAt: number; refreshing: boolean }
  | { kind: 'error'; msg: string };

type Row = { type: 'match'; match: ContactMatch } | { type: 'invite'; candidate: InviteCandidate } | { type: 'more'; remaining: number };
type Section = { title: string; data: Row[] };

export default function FindFriendsView({ userId, myEmail, onBack, onGoToSettings }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' });
  const [hasPhone, setHasPhone] = useState<boolean | null>(null);
  const [query, setQuery] = useState('');
  const [inviteLimit, setInviteLimit] = useState(INVITE_PREVIEW);

  const runScan = useCallback(async (keepShowing?: Extract<Phase, { kind: 'done' }>) => {
    setPhase(keepShowing ? { ...keepShowing, refreshing: true } : { kind: 'scanning' });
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
      await Promise.all([rememberMatchIds(userId, ids), setCachedScan(userId, { scan, newIds: [...newIds] })]);
      setPhase({ kind: 'done', scan, newIds, invited, syncedAt: Date.now(), refreshing: false });
    } catch (e: unknown) {
      const err = e as { message?: string };
      if (keepShowing) setPhase({ ...keepShowing, refreshing: false });
      else setPhase({ kind: 'error', msg: err.message ?? 'Could not read your contacts' });
    }
  }, [userId, myEmail]);

  // Permission first; then cache; then a sync only if there is nothing
  // cached or it has gone stale.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { status } = await getContactsPermission();
      if (cancelled) return;
      if (status === PermissionStatus.DENIED) return setPhase({ kind: 'gate', blocked: true });
      if (status !== PermissionStatus.GRANTED) return setPhase({ kind: 'gate', blocked: false });

      const [cached, invited, ownPhone] = await Promise.all([
        getCachedScan<{ scan: ContactScan; newIds: string[] }>(userId),
        getInvitedHashes(userId),
        getVerifiedPhone(userId),
      ]);
      if (cancelled) return;
      setHasPhone(Boolean(ownPhone));
      if (cached) {
        const shown: Extract<Phase, { kind: 'done' }> = {
          kind: 'done',
          scan: cached.scan.scan,
          newIds: new Set(cached.scan.newIds),
          invited,
          syncedAt: cached.at,
          refreshing: false,
        };
        setPhase(shown);
        if (Date.now() - cached.at > AUTO_SYNC_AFTER_MS) runScan(shown);
      } else {
        runScan();
      }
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
    const fresh = matches.filter((m) => phase.newIds.has(m.id) && filterMatch(m));
    const rest = matches.filter((m) => !phase.newIds.has(m.id) && filterMatch(m));
    const out: Section[] = [];
    if (fresh.length) out.push({ title: 'New since last sync', data: fresh.map((match) => ({ type: 'match', match })) });
    if (rest.length) out.push({ title: 'On Our Atlas', data: rest.map((match) => ({ type: 'match', match })) });
    const inv = invitable.filter((c) => !q || c.name.toLowerCase().includes(q));
    if (inv.length) {
      // Searching shows everything that matches; otherwise a preview + Show more.
      const limit = q ? inv.length : inviteLimit;
      const shown = inv.slice(0, limit);
      const rows: Row[] = shown.map((candidate) => ({ type: 'invite', candidate }));
      if (inv.length > shown.length) rows.push({ type: 'more', remaining: inv.length - shown.length });
      out.push({ title: `Not on Our Atlas (${inv.length})`, data: rows });
    }
    return out;
  }, [phase, query, inviteLimit]);

  const header = (
    <View className="flex-row items-center gap-2 pb-2">
      <Pressable onPress={onBack} hitSlop={10} className="p-1">
        <ChevronLeft size={22} color="#F2F2F5" />
      </Pressable>
      <Text className="text-lg font-semibold text-[#F2F2F5]">Find friends</Text>
    </View>
  );

  if (phase.kind === 'checking' || phase.kind === 'scanning') {
    return (
      <View className="px-6 pt-2">
        {header}
        <View className="items-center py-16">
          <ActivityIndicator color="#8E8E98" />
          {phase.kind === 'scanning' ? <Text className="mt-3 text-sm text-[#8E8E98]">Checking your contacts…</Text> : null}
        </View>
      </View>
    );
  }

  if (phase.kind === 'gate') {
    return (
      <View className="px-6 pt-2">
        {header}
        <ContactsPermissionGate blocked={phase.blocked} onContinue={handleContinue} />
      </View>
    );
  }

  if (phase.kind === 'error') {
    return (
      <View className="px-6 pt-2">
        {header}
        <Text className="text-sm text-red-400">{phase.msg}</Text>
        <Pressable onPress={() => runScan()} className="mt-3 items-center rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 active:opacity-70">
          <Text className="text-sm text-[#F2F2F5]">Try again</Text>
        </Pressable>
      </View>
    );
  }

  const done = phase;
  return (
    <SectionList
      sections={sections}
      keyExtractor={(row) =>
        row.type === 'match' ? `m:${row.match.id}` : row.type === 'invite' ? `i:${row.candidate.phoneSha256}` : 'more'
      }
      stickySectionHeadersEnabled={false}
      contentContainerClassName="px-6 pt-2 pb-12"
      refreshControl={<RefreshControl refreshing={done.refreshing} onRefresh={() => runScan(done)} tintColor="#8E8E98" />}
      ListHeaderComponent={
        <View className="gap-3">
          {header}
          <View className="flex-row items-center justify-between">
            <Text className="text-xs text-[#52525C]">
              {done.refreshing ? 'Syncing…' : `Synced ${relative(done.syncedAt)}`}
            </Text>
            {!done.refreshing ? (
              <Pressable onPress={() => runScan(done)} hitSlop={8}>
                <Text className="text-xs text-[#3B7DD8]">Sync now</Text>
              </Pressable>
            ) : null}
          </View>
          {hasPhone === false ? <VerifyNudge matchCount={done.scan.matches.length} onPress={onGoToSettings} /> : null}
          {done.scan.limitedAccess ? (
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
        ) : item.type === 'invite' ? (
          <View className="mb-2">
            <ContactInviteRow myUserId={userId} candidate={item.candidate} invited={(item.candidate.phones ?? []).some((p) => done.invited.has(p.phoneSha256))} />
          </View>
        ) : (
          <Pressable
            onPress={() => setInviteLimit((n) => n + INVITE_PAGE)}
            className="items-center rounded-xl border border-dashed border-white/15 px-4 py-2.5 active:opacity-70">
            <Text className="text-xs text-[#8E8E98]">Show more ({item.remaining} left) — or search above</Text>
          </Pressable>
        )
      }
      ListEmptyComponent={
        <Text className="pt-6 text-center text-sm text-[#52525C]">
          {query ? 'No contacts match that search.' : 'No contacts with a phone number or email found.'}
        </Text>
      }
    />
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

function relative(ms: number): string {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}
