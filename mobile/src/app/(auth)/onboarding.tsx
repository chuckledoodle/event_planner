import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useRouter } from 'expo-router';
import type { Session } from '@supabase/supabase-js';

import { isProfileComplete, useSession, type Profile } from '@/lib/auth';
import {
  claimDeferredLinkFromClipboard,
  clearDeferredLink,
  clipboardMightHoldLink,
  peekDeferredLink,
  type DeferredLink,
} from '@/lib/deferred-link';
import { supabase } from '@/lib/supabase';

// The profile name worth prefilling, or null when there is nothing to apply
// (no profile / session yet, or the name is still the email-prefix seed).
function prefillName(profile: Profile | null, session: Session | null): string | null {
  if (!profile || !session) return null;
  const prefix = session.user.email?.split('@')[0] ?? '';
  return profile.name && profile.name !== prefix ? profile.name : null;
}

// One-time name entry for new signups. handle_new_user seeds name to the email
// prefix; this screen lets the user replace it with something real. Once saved,
// AuthGate lets them into the app shell.
//
// Phone is NOT collected here (removed 2026-09-13: the send-code step failed
// on startup for real users). Settings > Phone owns verification; a deferred
// number-bound invite stays stashed until the number is added there.
export default function OnboardingScreen() {
  const { session, profile, refreshProfile } = useSession();
  // Prefill the seed value only if it isn't the default email-prefix name —
  // otherwise leave blank so the user isn't confused into just accepting it.
  // Seeded at mount and re-applied whenever profile or session change,
  // during render (no effect: the field never paints empty first).
  const [name, setName] = useState(() => prefillName(profile, session) ?? '');
  const [seenSeed, setSeenSeed] = useState({ profile, session });
  if (seenSeed.profile !== profile || seenSeed.session !== session) {
    setSeenSeed({ profile, session });
    const seed = prefillName(profile, session);
    if (seed !== null) setName(seed);
  }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<
    { kind: 'none' } | { kind: 'offer' } | { kind: 'found'; link: DeferredLink }
  >({ kind: 'none' });
  const router = useRouter();

  // Saving the name is what triggers AuthGate to route into (app). A deferred
  // profile link (from a /p/<code> visit before install) is honored here; a
  // deferred invite is consumed by the phone field in Settings instead.
  async function handleSave() {
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) return setError('Name is required');
    if (trimmed.length > 100) return setError('Name must be 100 characters or fewer');
    if (!session) return setError('Not authenticated');
    if (!isProfileComplete(trimmed, session.user.email ?? '')) {
      return setError(`Pick something other than "${session.user.email?.split('@')[0]}"`);
    }
    setLoading(true);
    const { error } = await supabase
      .from('users')
      .update({ name: trimmed })
      .eq('id', session.user.id);
    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }
    const pending = await peekDeferredLink();
    await refreshProfile(); // AuthGate then routes to (app)
    if (pending?.kind === 'profile') {
      await clearDeferredLink();
      router.replace(`/p/${pending.code}`);
    } else if (pending?.kind === 'event') {
      await clearDeferredLink();
      router.replace({ pathname: '/events/[id]', params: { id: pending.eventId, ...(pending.token ? { invite: pending.token } : {}) } });
    }
  }

  // "Were you invited?" -- the web landing page copies a token to the
  // clipboard before sending people to the App Store. Reading it triggers
  // the iOS paste prompt, so it only happens on an explicit tap, and the
  // offer only appears when the clipboard holds *something*.
  useEffect(() => {
    let cancelled = false;
    Promise.all([peekDeferredLink(), clipboardMightHoldLink()]).then(([pending, maybe]) => {
      if (cancelled) return;
      if (pending) setInvite({ kind: 'found', link: pending });
      else if (maybe && Platform.OS !== 'web') setInvite({ kind: 'offer' });
    });
    return () => { cancelled = true; };
  }, []);

  async function checkClipboard() {
    const link = await claimDeferredLinkFromClipboard();
    setInvite(link ? { kind: 'found', link } : { kind: 'none' });
  }

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-5xl font-bold tracking-widest text-[#F2F2F5]">ATLAS</Text>
          <Text className="mt-3 text-sm text-[#8E8E98]">
            Welcome. What should friends call you?
          </Text>

          {invite.kind === 'offer' ? (
            <Pressable onPress={checkClipboard} className="mt-6 w-full max-w-sm rounded-xl border border-[#3B7DD8]/40 bg-[#3B7DD8]/10 px-4 py-3 active:opacity-80">
              <Text className="text-sm text-[#F2F2F5]">Were you invited by a friend?</Text>
              <Text className="mt-1 text-xs text-[#3B7DD8]">Tap to check, then Allow the paste prompt.</Text>
            </Pressable>
          ) : invite.kind === 'found' ? (
            <View className="mt-6 w-full max-w-sm rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3">
              <Text className="text-sm text-[#F2F2F5]">
                {invite.link.kind === 'invite'
                  ? 'Invite found. Add your number in Settings and you’ll be connected automatically.'
                  : invite.link.kind === 'event'
                    ? 'Event link found. You’ll land on it once you’re in.'
                    : 'Profile link found. You’ll land there once you’re in.'}
              </Text>
            </View>
          ) : null}

          <View className="mt-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1523] p-6">
            <Text className="text-xs uppercase tracking-wider text-[#52525C]">Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor="#52525C"
              autoCapitalize="words"
              autoFocus
              maxLength={100}
              // text-[16px] not text-base: a lineHeight on an iOS TextInput clips descenders (g, p).
              className="mt-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]"
            />

            {error ? <Text className="mt-3 text-sm text-red-400">{error}</Text> : null}

            <Pressable
              onPress={handleSave}
              disabled={loading}
              className="mt-4 flex-row items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-50"
            >
              {loading
                ? <ActivityIndicator color="#fff" />
                : <Text className="text-base font-semibold text-white">Continue</Text>}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
