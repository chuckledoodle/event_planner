// /p/<code> -- someone's profile share link (Universal Link + web page).
//
// Signed in (app or web): name + photo + Add friend / View profile.
// Signed out (web, typically no app): name + photo + "Open in Our Atlas"
// which drops `ouratlas:profile:<code>` on the clipboard so a fresh install
// can land here after onboarding (see lib/deferred-link), then goes to the
// App Store. Signed out on native: stash + bounce to login; AuthGate brings
// the user back once they're in.

import Head from 'expo-router/head';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { useFriendSheet } from '@/components/friends/friend-sheet-context';
import { APP_STORE_URL } from '@/lib/app-store';
import { useSession } from '@/lib/auth';
import { clipboardPayload, stashDeferredLink } from '@/lib/deferred-link';
import { profileByCode, type PublicProfile } from '@/lib/friend-discovery';
import { supabase } from '@/lib/supabase';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; profile: PublicProfile };

export default function ProfileLinkScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { session, loading } = useSession();
  const { openFriend } = useFriendSheet();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [request, setRequest] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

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

  async function openInApp() {
    if (!code) return;
    try {
      await Clipboard.setStringAsync(clipboardPayload({ kind: 'profile', code }));
    } catch {
      // clipboard is best-effort
    }
    Linking.openURL(APP_STORE_URL);
  }

  const isMe = state.kind === 'ready' && !!session && state.profile.id === session.user.id;

  async function addFriend() {
    if (state.kind !== 'ready' || !session || isMe) return;
    setRequest('sending');
    const { error } = await supabase
      .from('friendships')
      .insert({ requester_id: session.user.id, addressee_id: state.profile.id, status: 'pending' });
    setRequest(error ? 'error' : 'sent');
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
              {isMe ? 'This is your profile link' : 'is on Our Atlas'}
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
                {request === 'sent' ? (
                  <Text className="text-center text-sm font-medium text-emerald-400">Request sent!</Text>
                ) : (
                  <Pressable onPress={addFriend} disabled={request === 'sending'} className="items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80 disabled:opacity-50">
                    {request === 'sending'
                      ? <ActivityIndicator color="#fff" />
                      : <Text className="text-sm font-semibold text-white">{request === 'error' ? 'Failed — retry' : 'Add friend'}</Text>}
                  </Pressable>
                )}
                {Platform.OS !== 'web' ? (
                  <Pressable onPress={() => openFriend(state.profile.id)} className="items-center rounded-xl border border-white/10 bg-white/5 px-6 py-3 active:opacity-70">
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
