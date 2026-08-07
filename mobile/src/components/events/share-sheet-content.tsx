// Share sheet body. Two ways to share:
//   1) Friends row (tap avatar → mark 'Sent ✓' locally). Real push notification
//      wiring is a separate task — this matches web's stub behavior for now.
//   2) 'More sharing options' → iOS native Share sheet with the universal
//      link URL (opens iMessage, WhatsApp, mail, etc.). Recipient tapping
//      the link lands on the web event detail page or opens Our Atlas if
//      installed (universal-link setup from Phase 2).

import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Image } from 'expo-image';
import { Share2, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, View } from 'react-native';

import type { ShareTarget } from './share-sheet-context';
import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

const EVENT_URL_BASE = 'https://event-planner-plum-chi.vercel.app/events';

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

function Avatar({ friend, sent }: { friend: Friend; sent: boolean }) {
  return (
    <View className="items-center gap-1.5" style={{ width: 72 }}>
      <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#080D16]">
        {friend.profile_photo_url ? (
          <Image source={{ uri: friend.profile_photo_url }} style={{ width: 56, height: 56 }} contentFit="cover" />
        ) : (
          <Text className="text-xl font-semibold text-[#8E8E98]">{friend.name.charAt(0).toUpperCase()}</Text>
        )}
        {sent ? (
          <View className="absolute inset-0 items-center justify-center bg-emerald-600/85">
            <Text className="text-lg font-bold text-white">✓</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} className="text-[11px] text-[#F2F2F5]" style={{ width: 68 }}>
        {friend.name.split(' ')[0]}
      </Text>
    </View>
  );
}

export default function ShareSheetContent({ target, onClose }: { target: ShareTarget; onClose: () => void }) {
  const { session } = useSession();
  const userId = session?.user.id;

  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('friendships')
      .select('requester_id, addressee_id, requester:users!requester_id(id,name,profile_photo_url), addressee:users!addressee_id(id,name,profile_photo_url)')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .eq('status', 'accepted');
    setFriends(
      ((data as unknown as FriendshipRow[]) ?? [])
        .map((f) => (f.requester_id === userId ? f.addressee : f.requester))
        .filter((f): f is Friend => f !== null)
    );
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  function handleFriendTap(friendId: string) {
    // TODO: real push notification once expo-notifications infra is in place.
    // For now, matches web's stub behavior: local 'Sent ✓' marker only.
    setSent((s) => new Set(s).add(friendId));
  }

  async function handleNativeShare() {
    setBusy(true);
    const url = `${EVENT_URL_BASE}/${target.eventId}`;
    try {
      await Share.share({ message: `Check out ${target.title} on Our Atlas: ${url}`, url });
    } catch {
      // Sharing cancelled by user — swallow.
    }
    setBusy(false);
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

      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <View className="pr-10">
          <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">Share</Text>
          <Text numberOfLines={2} className="mt-1 text-lg font-semibold text-[#F2F2F5]">
            {target.title}
          </Text>
        </View>

        <View className="mt-6">
          <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
            Send to a friend
          </Text>
          {friends === null ? (
            <View className="py-4">
              <ActivityIndicator color="#8E8E98" />
            </View>
          ) : friends.length === 0 ? (
            <Text className="py-2 text-sm text-[#52525C]">No friends yet.</Text>
          ) : (
            <BottomSheetScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {friends.map((f) => (
                <Pressable key={f.id} onPress={() => handleFriendTap(f.id)}>
                  <Avatar friend={f} sent={sent.has(f.id)} />
                </Pressable>
              ))}
            </BottomSheetScrollView>
          )}
        </View>

        <View className="mt-8 border-t border-white/10 pt-6">
          <Pressable
            onPress={handleNativeShare}
            disabled={busy}
            className="flex-row items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70 disabled:opacity-40">
            {busy ? (
              <ActivityIndicator color="#F2F2F5" />
            ) : (
              <>
                <Share2 size={15} color="#F2F2F5" />
                <Text className="text-sm font-semibold text-[#F2F2F5]">More sharing options</Text>
              </>
            )}
          </Pressable>
          <Text className="mt-2 text-center text-[11px] text-[#52525C]">
            Opens iMessage, mail, or any installed app.
          </Text>
        </View>
      </BottomSheetScrollView>
    </>
  );
}
