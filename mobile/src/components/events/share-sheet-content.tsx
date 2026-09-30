// Share sheet body. Two ways to share:
//   1) Friend picker with search + multi-select + explicit "Share" button.
//      On submit, batch-inserts rows into event_shares. Recipients don't get
//      notified yet (follow-up when push infrastructure lands); this stores
//      the intent so we have data to notify on later.
//   2) 'Copy link' / 'More sharing options' → the event URL with the
//      sender's generic invite token (/events/<id>?invite=<token>), via the
//      clipboard or the system share sheet (Messages, WhatsApp, mail, ...).
//      Tapping it opens Our Atlas if installed, else the web landing page
//      (app/events/[id].tsx): event card, "<name> invited you", friends
//      going, Get the app. The token is minted on first use.

import { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { Check, Link, Search, Share2, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, View } from 'react-native';

import type { ShareTarget } from './share-sheet-context';
import { useSession } from '@/lib/auth';
import { eventUrl, getOrCreateInviteToken } from '@/lib/event-invites';
import { EXTERNAL_EVENT_SHARE_ENABLED } from '@/lib/features';
import { STATUS_COLORS } from '@/lib/status-colors';
import { supabase } from '@/lib/supabase';

type Friend = {
  id: string;
  name: string;
  profile_photo_url: string | null;
};

type FriendshipRow = {
  requester_id: string;
  addressee_id: string;
  requester: Friend | null;
  addressee: Friend | null;
};

type SendState = 'idle' | 'sending' | 'sent';

export default function ShareSheetContent({ target, onClose }: { target: ShareTarget; onClose: () => void }) {
  const { session } = useSession();
  const userId = session?.user.id;

  const [friends, setFriends] = useState<Friend[] | null>(null);
  // Friends this event is already shared with (my event_shares rows for it).
  // Those rows are the record: the recipient dismissing the share deletes
  // the row, which is what re-opens sharing with them. Per event instance,
  // so other dates of a series stay shareable.
  const [alreadyShared, setAlreadyShared] = useState<Set<string>>(new Set());
  // Friends already Going / Interested on this event: they've seen it, so
  // the row shows their status instead of a checkbox (the DB refuses the
  // share too, 2026-09-22).
  const [rsvpByFriend, setRsvpByFriend] = useState<Record<string, 'going' | 'interested'>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SendState>('idle');
  const [nativeBusy, setNativeBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // The link is the same for every external share of this sheet; mint the
  // token once, on the first tap, and reuse it.
  const linkRef = useRef<Promise<string> | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const [{ data }, { data: shares }, { data: rsvps }] = await Promise.all([
      supabase
        .from('friendships')
        .select('requester_id, addressee_id, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .eq('status', 'accepted'),
      supabase
        .from('event_shares')
        .select('recipient_id')
        .eq('sender_id', userId)
        .eq('event_id', target.eventId),
      supabase
        .from('event_interests')
        .select('user_id, status')
        .eq('event_id', target.eventId),
    ]);
    setAlreadyShared(new Set(((shares ?? []) as { recipient_id: string }[]).map((r) => r.recipient_id)));
    const byFriend: Record<string, 'going' | 'interested'> = {};
    for (const r of (rsvps ?? []) as { user_id: string; status: 'going' | 'interested' }[]) byFriend[r.user_id] = r.status;
    setRsvpByFriend(byFriend);
    const byId = new Map<string, Friend>();
    for (const f of (data as unknown as FriendshipRow[]) ?? []) {
      const other = f.requester_id === userId ? f.addressee : f.requester;
      if (other && !byId.has(other.id)) byId.set(other.id, other);
    }
    const list = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    setFriends(list);
  }, [userId, target.eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!friends) return [];
    const q = query.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => f.name.toLowerCase().includes(q));
  }, [friends, query]);

  function toggle(id: string) {
    if (alreadyShared.has(id) || rsvpByFriend[id]) return;
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleShare() {
    if (!userId || selected.size === 0) return;
    setState('sending');
    const rows = Array.from(selected).map((recipientId) => ({
      sender_id: userId,
      recipient_id: recipientId,
      event_id: target.eventId,
    }));
    // upsert with ignoreDuplicates so re-sharing the same event with the same
    // friend is a no-op (unique constraint on sender+recipient+event).
    const { error } = await supabase
      .from('event_shares')
      .upsert(rows, { onConflict: 'sender_id,recipient_id,event_id', ignoreDuplicates: true });
    if (error) {
      setState('idle');
      return;
    }
    setAlreadyShared((prev) => new Set([...prev, ...selected]));
    setState('sent');
    setTimeout(onClose, 1200);
  }

  function shareLink(): Promise<string> {
    if (!linkRef.current) {
      linkRef.current = (userId ? getOrCreateInviteToken(userId) : Promise.resolve(null)).then((token) =>
        eventUrl(target.eventId, token),
      );
    }
    return linkRef.current;
  }

  async function handleCopyLink() {
    const url = await shareLink();
    try {
      await Clipboard.setStringAsync(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable — nothing to show
    }
  }

  async function handleNativeShare() {
    setNativeBusy(true);
    const url = await shareLink();
    try {
      await Share.share({ message: `Come to ${target.title} with me on Our Atlas: ${url}`, url });
    } catch {
      // Sharing cancelled by user — swallow.
    }
    setNativeBusy(false);
  }

  return (
    <>
      <Pressable
        onPress={onClose}
        hitSlop={12}
        style={{ position: 'absolute', top: 8, right: 12, zIndex: 10 }}
        className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
        <X size={16} color="#F2F2F5" />
      </Pressable>

      <BottomSheetScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled">
        <View className="pr-10">
          <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">Share</Text>
          <Text numberOfLines={2} className="mt-1 text-lg font-semibold text-[#F2F2F5]">
            {target.title}
          </Text>
        </View>

        <View className="mt-5 flex-row items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3">
          <Search size={14} color="#8E8E98" />
          <BottomSheetTextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search friends"
            placeholderTextColor="#52525C"
            autoCapitalize="none"
            autoCorrect={false}
            // text-[14px] not text-sm: a lineHeight on an iOS TextInput clips descenders (g, p).
            className="flex-1 py-3 text-[14px] text-[#F2F2F5]"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={14} color="#8E8E98" />
            </Pressable>
          ) : null}
        </View>

        <View className="mt-4">
          {friends === null ? (
            <View className="py-6">
              <ActivityIndicator color="#8E8E98" />
            </View>
          ) : friends.length === 0 ? (
            <Text className="py-4 text-center text-sm text-[#52525C]">
              You don&apos;t have any friends yet. Add some from your Profile.
            </Text>
          ) : filtered.length === 0 ? (
            <Text className="py-4 text-center text-sm text-[#52525C]">
              No friends match &quot;{query}&quot;.
            </Text>
          ) : (
            <View className="gap-1.5">
              {filtered.map((f) => (
                <FriendRow
                  key={f.id}
                  friend={f}
                  selected={selected.has(f.id)}
                  shared={alreadyShared.has(f.id)}
                  rsvp={rsvpByFriend[f.id] ?? null}
                  onToggle={() => toggle(f.id)}
                />
              ))}
            </View>
          )}
        </View>

        <Pressable
          onPress={handleShare}
          disabled={selected.size === 0 || state !== 'idle'}
          className={`mt-6 flex-row items-center justify-center gap-2 rounded-xl px-4 py-3 active:opacity-80 disabled:opacity-40 ${
            state === 'sent' ? 'bg-emerald-600' : 'bg-[#3B7DD8]'
          }`}>
          {state === 'sending' ? (
            <ActivityIndicator color="#fff" />
          ) : state === 'sent' ? (
            <>
              <Check size={16} color="#fff" strokeWidth={3} />
              <Text className="text-base font-semibold text-white">
                Sent to {selected.size} {selected.size === 1 ? 'friend' : 'friends'}
              </Text>
            </>
          ) : (
            <Text className="text-base font-semibold text-white">
              {selected.size === 0
                ? 'Select friends to share'
                : `Share with ${selected.size} ${selected.size === 1 ? 'friend' : 'friends'}`}
            </Text>
          )}
        </Pressable>

        {EXTERNAL_EVENT_SHARE_ENABLED ? (
        <View className="mt-8 border-t border-white/10 pt-6">
          <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">Invite someone not on Our Atlas</Text>
          <Pressable
            onPress={handleCopyLink}
            className="mt-3 flex-row items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70">
            {copied ? (
              <>
                <Check size={15} color="#34D399" strokeWidth={3} />
                <Text className="text-sm font-semibold text-emerald-400">Link copied</Text>
              </>
            ) : (
              <>
                <Link size={15} color="#F2F2F5" />
                <Text className="text-sm font-semibold text-[#F2F2F5]">Copy link</Text>
              </>
            )}
          </Pressable>
          <Pressable
            onPress={handleNativeShare}
            disabled={nativeBusy}
            className="mt-2 flex-row items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70 disabled:opacity-40">
            {nativeBusy ? (
              <ActivityIndicator color="#F2F2F5" />
            ) : (
              <>
                <Share2 size={15} color="#F2F2F5" />
                <Text className="text-sm font-semibold text-[#F2F2F5]">More sharing options</Text>
              </>
            )}
          </Pressable>
          <Text className="mt-2 text-center text-[11px] text-[#52525C]">
            They’ll see the event, that you invited them, and who’s going.
          </Text>
        </View>
        ) : null}
      </BottomSheetScrollView>
    </>
  );
}

function FriendRow({
  friend,
  selected,
  shared,
  rsvp,
  onToggle,
}: {
  friend: Friend;
  selected: boolean;
  /** Already shared with this friend: row is inert and says so. */
  shared: boolean;
  /** Friend's own RSVP on this event: row is inert and shows it. */
  rsvp: 'going' | 'interested' | null;
  onToggle: () => void;
}) {
  const inert = shared || rsvp !== null;
  return (
    <Pressable
      onPress={onToggle}
      disabled={inert}
      className={`flex-row items-center gap-3 rounded-xl border px-3 py-2.5 active:opacity-80 ${
        selected ? 'border-[#3B7DD8]/40 bg-[#3B7DD8]/10' : 'border-white/8 bg-[#080D16]'
      } ${inert ? 'opacity-60' : ''}`}>
      <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#080D16]">
        {friend.profile_photo_url ? (
          <Image source={{ uri: friend.profile_photo_url }} style={{ width: 40, height: 40 }} contentFit="cover" />
        ) : (
          <Text className="text-base font-semibold text-[#8E8E98]">
            {friend.name.charAt(0).toUpperCase()}
          </Text>
        )}
      </View>
      <Text className="flex-1 text-sm font-medium text-[#F2F2F5]" numberOfLines={1}>
        {friend.name}
      </Text>
      {rsvp ? (
        <View className="flex-row items-center gap-1.5 rounded-full bg-white/8 px-2 py-0.5">
          <View style={{ backgroundColor: STATUS_COLORS[rsvp], width: 6, height: 6, borderRadius: 3 }} />
          <Text className="text-[11px] font-semibold text-[#8E8E98]">{rsvp === 'going' ? 'Going' : 'Interested'}</Text>
        </View>
      ) : shared ? (
        <View className="flex-row items-center gap-1 rounded-full bg-white/8 px-2 py-0.5">
          <Check size={11} color="#8E8E98" strokeWidth={3} />
          <Text className="text-[11px] font-semibold text-[#8E8E98]">Shared</Text>
        </View>
      ) : (
        <View
          className={`h-6 w-6 items-center justify-center rounded-full border ${
            selected ? 'border-[#3B7DD8] bg-[#3B7DD8]' : 'border-white/20 bg-transparent'
          }`}>
          {selected ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
        </View>
      )}
    </Pressable>
  );
}
