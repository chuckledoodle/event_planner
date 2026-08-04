import { useState } from 'react';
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

import { supabase } from '@/lib/supabase';

type Mode = 'sign-in' | 'sign-up';

export default function LoginScreen() {
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    setInfo(null);
    if (!email || !password) {
      setError('Enter email and password');
      return;
    }
    setLoading(true);
    if (mode === 'sign-in') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(error.message);
      // On success, AuthGate in root layout redirects into the app.
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) setError(error.message);
      else if (!data.session) setInfo('Check your email for a confirmation link.');
    }
    setLoading(false);
  }

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-5xl font-bold tracking-widest text-[#F2F2F5]">ATLAS</Text>
          <Text className="mt-3 text-sm text-[#8E8E98]">The city, with your people.</Text>

          <View className="mt-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1523] p-6">
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor="#52525C"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-[#F2F2F5]"
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor="#52525C"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              className="mt-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-[#F2F2F5]"
            />

            {error ? <Text className="mt-3 text-sm text-red-400">{error}</Text> : null}
            {info ? <Text className="mt-3 text-sm text-emerald-400">{info}</Text> : null}

            <Pressable
              onPress={handleSubmit}
              disabled={loading}
              className="mt-4 flex-row items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-50"
            >
              {loading
                ? <ActivityIndicator color="#fff" />
                : (
                  <Text className="text-base font-semibold text-white">
                    {mode === 'sign-in' ? 'Sign in' : 'Create account'}
                  </Text>
                )}
            </Pressable>

            <Pressable
              onPress={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                setError(null);
                setInfo(null);
              }}
              className="mt-4"
            >
              <Text className="text-center text-xs text-[#8E8E98]">
                {mode === 'sign-in' ? "Don't have an account? " : 'Already have an account? '}
                <Text className="text-[#F2F2F5]">
                  {mode === 'sign-in' ? 'Sign up' : 'Sign in'}
                </Text>
              </Text>
            </Pressable>
          </View>

          <Text className="mt-6 text-center text-xs text-[#52525C]">
            Chart the city. Go with your people.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
