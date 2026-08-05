// Deep-link redemption target for /invite/{token} universal links. Calls
// the redeem_invite_link RPC (already exists — SECURITY DEFINER per Phase 0
// audit) and shows a success / error state. Success bounces to home.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';

type RpcResponse = {
  status: 'unauthenticated' | 'invalid' | 'self' | 'already_friends' | 'success';
  inviter_id?: string;
};

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const [state, setState] = useState<
    | { kind: 'pending' }
    | { kind: 'success' }
    | { kind: 'already' }
    | { kind: 'error'; message: string }
  >({ kind: 'pending' });

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!token) {
        setState({ kind: 'error', message: 'Invalid invite link' });
        return;
      }
      const { data, error } = await supabase.rpc('redeem_invite_link', { invite_token: token });
      if (cancelled) return;
      if (error) {
        setState({ kind: 'error', message: error.message });
        return;
      }
      const result = data as RpcResponse;
      switch (result.status) {
        case 'success':
          setState({ kind: 'success' });
          setTimeout(() => router.replace('/'), 800);
          break;
        case 'already_friends':
          setState({ kind: 'already' });
          break;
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
  }, [token, router]);

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <View className="flex-1 items-center justify-center px-8">
        {state.kind === 'pending' ? (
          <ActivityIndicator color="#8E8E98" />
        ) : (
          <>
            <Text className="text-5xl">
              {state.kind === 'success' ? '🎉' : state.kind === 'already' ? '👋' : '🤔'}
            </Text>
            <Text className="mt-4 text-center text-xl font-bold text-[#F2F2F5]">
              {state.kind === 'success'
                ? "You're connected!"
                : state.kind === 'already'
                  ? 'Already friends!'
                  : 'Something went wrong'}
            </Text>
            <Text className="mt-2 text-center text-sm text-[#8E8E98]">
              {state.kind === 'success'
                ? 'Taking you to the map…'
                : state.kind === 'already'
                  ? "You're already connected."
                  : state.kind === 'error'
                    ? state.message
                    : ''}
            </Text>
            {state.kind !== 'success' ? (
              <Pressable
                onPress={() => router.replace('/')}
                className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-2.5 active:opacity-80">
                <Text className="text-sm font-semibold text-white">Go to map</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
