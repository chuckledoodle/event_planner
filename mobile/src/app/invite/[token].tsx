// /invite/<token> -- both kinds of invite link.
//
// Generic link (no target number): signed-in tap = instant friendship via
// redeem_invite_link, then the inviter's profile sheet opens over the map.
// Opening the link dismisses any sheet that was up.
// Number-bound link: the RPC answers 'phone_required'; the token is stashed
// and the Settings phone field redeems it against the number
// the user types -- see lib/friend-discovery.redeemPhoneInvite.
//
// Signed out on the web = landing page: inviter's name + photo + "Open in
// Our Atlas", which drops `ouratlas:invite:<token>` on the clipboard for the
// post-install welcome, then heads to the App Store. Signed out on native:
// stash + login; the Settings phone field picks it up after onboarding.

import Head from 'expo-router/head';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useShareSheet } from '@/components/events/share-sheet-context';
import { useFriendSheet } from '@/components/friends/friend-sheet-context';
import { APP_STORE_URL } from '@/lib/app-store';
import { useSession } from '@/lib/auth';
import { clipboardPayload, stashDeferredLink } from '@/lib/deferred-link';
import { invitePreview, type InvitePreview } from '@/lib/friend-discovery';
import { supabase } from '@/lib/supabase';

type RpcResponse = {
  status: 'unauthenticated' | 'invalid' | 'self' | 'already_friends' | 'phone_required' | 'success';
  inviter_id?: string;
};

type State =
  | { kind: 'pending' }
  | { kind: 'landing'; preview: InvitePreview | null }
  | { kind: 'success' }
  | { kind: 'already'; inviterId?: string }
  | { kind: 'phone_required'; preview: InvitePreview | null }
  | { kind: 'error'; message: string };

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { session, loading } = useSession();
  const { closeEvent, bumpRefresh } = useEventSheet();
  const { openFriend, closeFriend } = useFriendSheet();
  const { closeShare } = useShareSheet();
  const [state, setState] = useState<State>({ kind: 'pending' });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    closeEvent();
    closeFriend();
    closeShare();
  }, [closeEvent, closeFriend, closeShare]);

  function showInviter(inviterId: string | undefined, preview: InvitePreview | null) {
    router.replace('/');
    if (Platform.OS === 'web' || !inviterId) return;
    openFriend(inviterId, preview ? { name: preview.name, profilePhotoUrl: preview.profile_photo_url } : undefined);
  }

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    async function run() {
      if (!token) return setState({ kind: 'error', message: 'Invalid invite link' });

      if (!session) {
        await stashDeferredLink({ kind: 'invite', token });
        if (Platform.OS !== 'web') return router.replace('/(auth)/login');
        const preview = await invitePreview(token);
        if (!cancelled) setState({ kind: 'landing', preview });
        return;
      }

      const { data, error } = await supabase.rpc('redeem_invite_link', { invite_token: token });
      if (cancelled) return;
      if (error) return setState({ kind: 'error', message: error.message });
      const result = data as RpcResponse;
      switch (result.status) {
        case 'success': {
          setState({ kind: 'success' });
          // New friend: the map + feeds should show their RSVPs right away.
          bumpRefresh();
          const preview = await invitePreview(token);
          if (cancelled) return;
          setTimeout(() => showInviter(result.inviter_id, preview), 800);
          break;
        }
        case 'already_friends':
          setState({ kind: 'already', inviterId: result.inviter_id });
          break;
        case 'phone_required': {
          await stashDeferredLink({ kind: 'invite', token });
          const preview = await invitePreview(token);
          if (!cancelled) setState({ kind: 'phone_required', preview });
          break;
        }
        case 'self':
          setState({ kind: 'error', message: "You can't add yourself." });
          break;
        case 'invalid':
          setState({ kind: 'error', message: 'Invalid invite link.' });
          break;
        case 'unauthenticated':
          setState({ kind: 'error', message: 'Sign in to accept invites.' });
          break;
      }
    }
    run();
    return () => { cancelled = true; };
    // showInviter/bumpRefresh are stable context callbacks + router; the RPC
    // must run once per token/session, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, session, loading, router]);

  async function openInApp() {
    if (!token) return;
    try {
      await Clipboard.setStringAsync(clipboardPayload({ kind: 'invite', token }));
    } catch {
      // best-effort
    }
    Linking.openURL(APP_STORE_URL);
  }

  const inviterName = state.kind === 'landing' || state.kind === 'phone_required' ? state.preview?.name : undefined;
  const inviterPhoto = state.kind === 'landing' || state.kind === 'phone_required' ? state.preview?.profile_photo_url : undefined;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      {Platform.OS === 'web' ? (
        <Head>
          <meta name="robots" content="noindex" />
        </Head>
      ) : null}
      <View className="flex-1 items-center justify-center px-8">
        {state.kind === 'pending' ? (
          <ActivityIndicator color="#8E8E98" />
        ) : state.kind === 'landing' || state.kind === 'phone_required' ? (
          <>
            <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#0F1523]">
              {inviterPhoto ? (
                <Image source={{ uri: inviterPhoto }} style={{ width: 96, height: 96 }} contentFit="cover" />
              ) : (
                <Text className="text-3xl text-[#F2F2F5]">{inviterName?.[0]?.toUpperCase() ?? '👋'}</Text>
              )}
            </View>
            <Text className="mt-4 text-center text-xl font-bold text-[#F2F2F5]">
              {inviterName ? `${inviterName} invited you` : 'You’ve been invited'}
            </Text>
            {state.kind === 'landing' ? (
              <>
                <Text className="mt-2 text-center text-sm text-[#8E8E98]">
                  {state.preview?.expired ? 'This invite has expired — ask for a new one.' : 'Join Our Atlas to connect.'}
                </Text>
                {!state.preview?.expired ? (
                  <Pressable onPress={openInApp} className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80">
                    <Text className="text-sm font-semibold text-white">Open in Our Atlas</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <>
                <Text className="mt-2 text-center text-sm text-[#8E8E98]">
                  This invite is tied to your phone number. Add it in Settings and you’ll be connected automatically.
                </Text>
                <Pressable
                  onPress={() => router.replace({ pathname: '/(app)/profile', params: { tab: 'settings' } })}
                  className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80">
                  <Text className="text-sm font-semibold text-white">Add my number</Text>
                </Pressable>
              </>
            )}
          </>
        ) : (
          <>
            <Text className="text-5xl">
              {state.kind === 'success' ? '🎉' : state.kind === 'already' ? '👋' : '🤔'}
            </Text>
            <Text className="mt-4 text-center text-xl font-bold text-[#F2F2F5]">
              {state.kind === 'success' ? "You're connected!" : state.kind === 'already' ? 'Already friends!' : 'Something went wrong'}
            </Text>
            <Text className="mt-2 text-center text-sm text-[#8E8E98]">
              {state.kind === 'success'
                ? 'Opening their profile…'
                : state.kind === 'already'
                  ? "You're already connected."
                  : state.kind === 'error'
                    ? state.message
                    : ''}
            </Text>
            {state.kind === 'already' ? (
              <Pressable
                onPress={() => showInviter(state.inviterId, null)}
                className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-2.5 active:opacity-80">
                <Text className="text-sm font-semibold text-white">{state.inviterId && Platform.OS !== 'web' ? 'View profile' : 'Go to map'}</Text>
              </Pressable>
            ) : state.kind !== 'success' ? (
              <Pressable onPress={() => router.replace('/')} className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-2.5 active:opacity-80">
                <Text className="text-sm font-semibold text-white">Go to map</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
