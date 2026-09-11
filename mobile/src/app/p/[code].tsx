// /p/<code> -- someone's profile share link (Universal Link + web page).
//
// Signed in (app or web): name + photo + the live relation to this person:
// Add friend / Request sent / Accept request / You're friends. The relation
// is read on open and kept fresh over Realtime, so when the other side
// accepts while this screen is up it flips on its own and their profile
// sheet opens. Opening the link also dismisses any sheet that was up.
// Signed out (web, typically no app): name + photo + "Open in Our Atlas"
// which drops `ouratlas:profile:<code>` on the clipboard so a fresh install
// can land here after onboarding (see lib/deferred-link), then goes to the
// App Store. Signed out on native: stash + bounce to login; AuthGate brings
// the user back once they're in.

import Head from 'expo-router/head';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useShareSheet } from '@/components/events/share-sheet-context';
import { useFriendSheet } from '@/components/friends/friend-sheet-context';
import { APP_STORE_URL } from '@/lib/app-store';
import { useSession } from '@/lib/auth';
import { clipboardPayload, stashDeferredLink } from '@/lib/deferred-link';
import { profileByCode, type PublicProfile } from '@/lib/friend-discovery';
import { describeFriendship, lookupFriendship, sendFriendRequest } from '@/lib/friend-requests';
import { supabase } from '@/lib/supabase';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; profile: PublicProfile };

// Where we stand with this person. 'unknown' until the first lookup lands.
type Relation = 'unknown' | 'none' | 'sent' | 'received' | 'friends';

export default function ProfileLinkScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { session, loading } = useSession();
  const { closeEvent, bumpRefresh } = useEventSheet();
  const { openFriend, closeFriend } = useFriendSheet();
  const { closeShare } = useShareSheet();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [relation, setRelation] = useState<Relation>('unknown');
  const [receivedId, setReceivedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const myId = session?.user.id ?? null;
  const otherId = state.kind === 'ready' ? state.profile.id : null;
  const isMe = !!myId && myId === otherId;

  // A link opened from an event list or a share sheet should land on this
  // page alone, not underneath whatever sheet was up.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    closeEvent();
    closeFriend();
    closeShare();
  }, [closeEvent, closeFriend, closeShare]);

  useEffect(() => {
    let cancelled = false;
    (code ? profileByCode(code) : Promise.resolve(null)).then((p) => {
      if (cancelled) return;
      setState(p ? { kind: 'ready', profile: p } : { kind: 'missing' });
    });
    return () => { cancelled = true; };
  }, [code]);

  // Native + signed out: remember where we were headed and go sign in.
  useEffect(() => {
    if (loading || session || Platform.OS === 'web' || !code) return;
    stashDeferredLink({ kind: 'profile', code }).then(() => router.replace('/(auth)/login'));
  }, [loading, session, code, router]);

  const refreshRelation = useCallback(async () => {
    if (!myId || !otherId || myId === otherId) return;
    try {
      const rel = describeFriendship(await lookupFriendship(myId, otherId), myId);
      if (!rel) setRelation('none');
      else if (rel.status === 'already_friends') setRelation('friends');
      else if (rel.status === 'already_pending') setRelation('sent');
      else if (rel.status === 'received') {
        setReceivedId(rel.friendshipId);
        setRelation('received');
      }
    } catch {
      // keep the last known relation; the button still works
    }
  }, [myId, otherId]);

  useEffect(() => {
    refreshRelation();
  }, [refreshRelation]);

  // Realtime: rows where I'm either side. Covers "they accepted my request"
  // and "they asked me first while I was looking at this page".
  useEffect(() => {
    if (!myId || !otherId || myId === otherId) return;
    const onChange = () => { refreshRelation(); };
    const channel = supabase
      .channel(`profile-link:${myId}:${otherId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `requester_id=eq.${myId}` }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `addressee_id=eq.${myId}` }, onChange)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [myId, otherId, refreshRelation]);

  // Friends (already, or just now): go straight to their profile.
  const openedRef = useRef(false);
  useEffect(() => {
    if (relation !== 'friends' || Platform.OS === 'web' || openedRef.current || state.kind !== 'ready') return;
    openedRef.current = true;
    openFriend(state.profile.id, { name: state.profile.name, profilePhotoUrl: state.profile.profile_photo_url });
  }, [relation, state, openFriend]);

  async function openInApp() {
    if (!code) return;
    try {
      await Clipboard.setStringAsync(clipboardPayload({ kind: 'profile', code }));
    } catch {
      // clipboard is best-effort
    }
    Linking.openURL(APP_STORE_URL);
  }

  async function addFriend() {
    if (!myId || !otherId || isMe) return;
    setBusy(true);
    setFailed(false);
    const result = await sendFriendRequest(myId, otherId);
    setBusy(false);
    if (result.status === 'sent' || result.status === 'already_pending') setRelation('sent');
    else if (result.status === 'already_friends') setRelation('friends');
    else if (result.status === 'received') {
      setReceivedId(result.friendshipId);
      setRelation('received');
    } else setFailed(true);
  }

  async function acceptRequest() {
    if (!myId || !receivedId) return;
    setBusy(true);
    setFailed(false);
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('id', receivedId)
      .eq('addressee_id', myId);
    setBusy(false);
    if (error) return setFailed(true);
    setRelation('friends');
    bumpRefresh();
  }

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      {Platform.OS === 'web' ? (
        <Head>
          <meta name="robots" content="noindex" />
        </Head>
      ) : null}
      <View className="flex-1 items-center justify-center px-8">
        {state.kind === 'loading' ? (
          <ActivityIndicator color="#8E8E98" />
        ) : state.kind === 'missing' ? (
          <>
            <Text className="text-center text-xl font-bold text-[#F2F2F5]">This link isn’t active</Text>
            <Text className="mt-2 text-center text-sm text-[#8E8E98]">The person may have turned it off or replaced it.</Text>
            <Pressable onPress={() => router.replace('/')} className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-2.5 active:opacity-80">
              <Text className="text-sm font-semibold text-white">Go to Our Atlas</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#0F1523]">
              {state.profile.profile_photo_url ? (
                <Image source={{ uri: state.profile.profile_photo_url }} style={{ width: 96, height: 96 }} contentFit="cover" />
              ) : (
                <Text className="text-3xl text-[#F2F2F5]">{state.profile.name[0]?.toUpperCase() ?? '?'}</Text>
              )}
            </View>
            <Text className="mt-4 text-center text-xl font-bold text-[#F2F2F5]">{state.profile.name}</Text>
            <Text className="mt-1 text-center text-sm text-[#8E8E98]">
              {isMe
                ? 'This is your profile link'
                : relation === 'friends'
                  ? "You're friends"
                  : relation === 'received'
                    ? 'sent you a friend request'
                    : 'is on Our Atlas'}
            </Text>

            {isMe ? (
              <View className="mt-8 w-full max-w-xs gap-2">
                <Text className="text-center text-sm text-[#8E8E98]">
                  Anyone who opens it sees this page and can send you a friend request.
                </Text>
                <Pressable
                  onPress={() => router.replace({ pathname: '/(app)/profile', params: { tab: 'friends' } })}
                  className="mt-2 items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80">
                  <Text className="text-sm font-semibold text-white">Share it from Friends</Text>
                </Pressable>
                <Pressable onPress={() => router.replace('/')} className="items-center py-2 active:opacity-70">
                  <Text className="text-xs text-[#52525C]">Back to the map</Text>
                </Pressable>
              </View>
            ) : session ? (
              <View className="mt-8 w-full max-w-xs gap-2">
                {relation === 'sent' ? (
                  <Text className="text-center text-sm font-medium text-emerald-400">
                    Request sent — you’ll be connected once they accept.
                  </Text>
                ) : relation === 'received' ? (
                  <Pressable onPress={acceptRequest} disabled={busy} className="items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80 disabled:opacity-50">
                    {busy ? <ActivityIndicator color="#fff" /> : <Text className="text-sm font-semibold text-white">Accept request</Text>}
                  </Pressable>
                ) : relation === 'friends' ? null : (
                  <Pressable onPress={addFriend} disabled={busy} className="items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80 disabled:opacity-50">
                    {busy
                      ? <ActivityIndicator color="#fff" />
                      : <Text className="text-sm font-semibold text-white">{failed ? 'Failed — retry' : 'Add friend'}</Text>}
                  </Pressable>
                )}
                {Platform.OS !== 'web' ? (
                  <Pressable
                    onPress={() => openFriend(state.profile.id, { name: state.profile.name, profilePhotoUrl: state.profile.profile_photo_url })}
                    className="items-center rounded-xl border border-white/10 bg-white/5 px-6 py-3 active:opacity-70">
                    <Text className="text-sm font-medium text-[#F2F2F5]">View profile</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => router.replace('/')} className="items-center py-2 active:opacity-70">
                  <Text className="text-xs text-[#52525C]">Back to the map</Text>
                </Pressable>
              </View>
            ) : (
              <View className="mt-8 w-full max-w-xs gap-2">
                <Pressable onPress={openInApp} className="items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80">
                  <Text className="text-sm font-semibold text-white">Open in Our Atlas</Text>
                </Pressable>
                <Text className="text-center text-xs text-[#52525C]">Install the app, sign up, and you’ll land right here.</Text>
              </View>
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
