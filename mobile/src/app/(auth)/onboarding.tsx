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

import { isProfileComplete, useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// One-time name entry for new signups. handle_new_user seeds name to the email
// prefix; this screen lets the user replace it with something real. Once saved,
// AuthGate lets them into the app shell.
export default function OnboardingScreen() {
  const { session, profile, refreshProfile } = useSession();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    await refreshProfile(); // AuthGate then routes to (app)
  }

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-5xl font-bold tracking-widest text-[#F2F2F5]">ATLAS</Text>
          <Text className="mt-3 text-sm text-[#8E8E98]">Welcome. What should friends call you?</Text>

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
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
