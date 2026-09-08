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

import PhoneNumberField from '@/components/profile/phone-number-field';
import { isProfileComplete, useSession } from '@/lib/auth';
import {
  claimDeferredLinkFromClipboard,
  clearDeferredLink,
  clipboardMightHoldLink,
  peekDeferredLink,
  type DeferredLink,
} from '@/lib/deferred-link';
import { PHONE_VERIFICATION_ENABLED } from '@/lib/features';
import { supabase } from '@/lib/supabase';

// One-time name entry for new signups. handle_new_user seeds name to the email
// prefix; this screen lets the user replace it with something real. Once saved,
// AuthGate lets them into the app shell.
//
// Phone is collected here too, but strictly optionally and only after the name
// is saved -- it powers contact matching later (see the spec) and gating entry
// on it would cost signups for a feature the user hasn't met yet. When
// PHONE_VERIFICATION_ENABLED is off there's no provider to send a code, so
// that step is skipped and this collapses back to a single name screen.
export default function OnboardingScreen() {
  const { session, profile, refreshProfile } = useSession();
  const [name, setName] = useState('');
  const [step, setStep] = useState<'name' | 'phone'>('name');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<
    { kind: 'none' } | { kind: 'offer' } | { kind: 'found'; link: DeferredLink }
  >({ kind: 'none' });
  const router = useRouter();

  // Prefill the seed value only if it isn't the default email-prefix name —
  // otherwise leave blank so the user isn't confused into just accepting it.
  useEffect(() => {
    if (!profile || !session) return;
    const prefix = session.user.email?.split('@')[0] ?? '';
    if (profile.name && profile.name !== prefix) setName(profile.name);
  }, [profile, session]);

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
    if (!PHONE_VERIFICATION_ENABLED) {
      await refreshProfile(); // AuthGate then routes to (app)
      return;
    }
    setLoading(false);
    setStep('phone');
  }

  // Leaving onboarding is what triggers AuthGate to route into (app). A
  // deferred profile link (from a /p/<code> visit before install) is honored
  // here; a deferred invite is consumed by the phone step instead.
  async function handleFinish() {
    setLoading(true);
    const pending = await peekDeferredLink();
    await refreshProfile();
    if (pending?.kind === 'profile') {
      await clearDeferredLink();
      router.replace(`/p/${pending.code}`);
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
            {step === 'name'
              ? 'Welcome. What should friends call you?'
              : 'Want friends to find you?'}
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
                  ? 'Invite found. Add your number on the next step to connect automatically.'
                  : 'Profile link found. You’ll land there once you’re in.'}
              </Text>
            </View>
          ) : null}

          {step === 'name' ? (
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
                className="mt-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-[#F2F2F5]"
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
          ) : (
            <View className="mt-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1523] p-6">
              <Text className="text-xs uppercase tracking-wider text-[#52525C]">
                Phone (optional)
              </Text>
              <View className="mt-2">
                {session ? (
                  <PhoneNumberField
                    userId={session.user.id}
                    helpText="We'll text you a code to confirm it's yours. Friends who already have your number can then find you from their contacts. Never shown on your profile, and you can add or remove it later in Settings."
                  />
                ) : null}
              </View>

              <Pressable
                onPress={handleFinish}
                disabled={loading}
                className="mt-5 flex-row items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-50"
              >
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Text className="text-base font-semibold text-white">Done</Text>}
              </Pressable>

              <Pressable onPress={handleFinish} disabled={loading} className="mt-3 items-center py-1 active:opacity-70">
                <Text className="text-sm text-[#52525C]">Skip for now</Text>
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
