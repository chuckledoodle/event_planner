import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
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
import type { User } from '@supabase/supabase-js';

import { Apple } from 'lucide-react-native';

import { APP_STORE_URL } from '@/lib/app-store';
import { useSession } from '@/lib/auth';
import {
  getLastAuthProvider,
  rememberAuthProvider,
  type AuthProviderName,
} from '@/lib/last-auth-provider';
import { supabase } from '@/lib/supabase';

// Ensures the auth session browser closes properly after the redirect fires
// (documented Expo requirement for openAuthSessionAsync).
WebBrowser.maybeCompleteAuthSession();

type Mode = 'sign-in' | 'sign-up';

const LAST_PROVIDER_HINT: Record<AuthProviderName, string> = {
  apple: 'You signed in with Apple last time.',
  google: 'You signed in with Google last time.',
  email: 'You signed in with an email and password last time.',
};

// Apple hands the display name back on the credential, never inside the identity
// token, and only on the very first authorization for this Apple ID + app. The
// handle_new_user trigger therefore seeds `name` to the email prefix, so persist
// the real name here — the app must not ask for it afterwards (App Store
// guideline 4). The `.eq('name', prefix)` guard keeps this a one-shot write: a
// name the user has since edited in Settings is left alone.
async function saveAppleName(
  credential: AppleAuthentication.AppleAuthenticationCredential,
  user: User | null,
) {
  const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (!fullName || !user) return;
  const prefix = user.email?.split('@')[0] ?? '';
  await supabase.from('users').update({ name: fullName }).eq('id', user.id).eq('name', prefix);
}

export default function LoginScreen() {
  const { session, profile, profileError, refreshProfile } = useSession();
  // Signed in but the users row didn't load: AuthGate can't route, so say so
  // here instead of leaving a silent, stuck login screen.
  const profileStalled = !!session && !profile && !!profileError;
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [lastProvider, setLastProvider] = useState<AuthProviderName | null>(null);
  // The email form is a fallback behind a link, as on most social apps; it
  // opens by itself for people who signed in with email last time.
  const [showEmail, setShowEmail] = useState(false);

  // Sign in with Apple only exists on real iOS devices. Feature-detect once.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => {});
  }, []);

  useEffect(() => {
    getLastAuthProvider().then((provider) => {
      setLastProvider(provider);
      if (provider === 'email') setShowEmail(true);
    });
  }, []);

  async function handleApple() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) throw new Error('No identity token from Apple');
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (error) {
        setError(error.message);
      } else {
        await saveAppleName(credential, data.user);
        await refreshProfile(); // pick up the name we just wrote
        await rememberAuthProvider('apple');
      }
    } catch (e: unknown) {
      const err = e as { code?: string; message?: string };
      if (err.code === 'ERR_REQUEST_CANCELED') {
        // User cancelled — no message needed.
      } else {
        setError(err.message ?? 'Apple sign-in failed');
      }
    }
    setLoading(false);
  }

  async function handleGoogle() {
    setError(null);
    setInfo(null);
    setLoading(true);
    if (Platform.OS === 'web') {
      // Web: full-page redirect. Supabase sends the browser to Google, which
      // returns to /auth/callback?code=… — the PKCE code is auto-exchanged by
      // detectSessionInUrl on load (see lib/supabase). The page navigates away,
      // so nothing after this runs on success.
      // The page navigates away on success, so there's no "after" to record in.
      // Recorded up front; a cancelled sign-in leaves a stale hint, which is
      // cosmetic.
      await rememberAuthProvider('google');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) {
        setError(error.message);
        setLoading(false);
      }
      return;
    }
    // Native: atlas://auth/callback — Supabase redirects the browser here after
    // Google finishes; openAuthSessionAsync catches the redirect, returns the URL.
    const redirectTo = Linking.createURL('auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data?.url) {
      setError(error?.message ?? 'Could not start Google sign-in');
      setLoading(false);
      return;
    }
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success' || !result.url) {
      setLoading(false);
      return; // user cancelled
    }
    const parsed = Linking.parse(result.url);
    const code = (parsed.queryParams?.code as string | undefined) ?? undefined;
    if (!code) {
      setError('No auth code returned');
      setLoading(false);
      return;
    }
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) setError(exchangeError.message);
    else await rememberAuthProvider('google');
    setLoading(false);
    // AuthGate handles routing on the successful session change.
  }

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
      else await rememberAuthProvider('email');
      // On success, AuthGate in root layout redirects into the app.
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) setError(error.message);
      else {
        await rememberAuthProvider('email');
        if (!data.session) setInfo('Check your email for a confirmation link.');
      }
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
          <Text className="mt-3 text-center text-sm text-[#8E8E98]">
            Meet up with friends or friends of friends. Do stuff near you.
          </Text>

          <View className="mt-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1523] p-6">
            {profileStalled ? (
              <View className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <Text className="text-sm text-[#F2F2F5]">You&apos;re signed in, but we couldn&apos;t load your profile.</Text>
                <Text className="mt-1 text-xs text-[#8E8E98]">{profileError}</Text>
                <View className="mt-3 flex-row gap-2">
                  <Pressable onPress={() => refreshProfile()} className="rounded-lg bg-[#3B7DD8] px-3 py-1.5 active:opacity-80">
                    <Text className="text-xs font-semibold text-white">Retry</Text>
                  </Pressable>
                  <Pressable onPress={() => supabase.auth.signOut()} className="rounded-lg border border-white/10 px-3 py-1.5 active:opacity-70">
                    <Text className="text-xs font-medium text-[#8E8E98]">Sign out</Text>
                  </Pressable>
                </View>
              </View>
            ) : lastProvider ? (
              <Text className="mb-4 text-center text-xs text-[#8E8E98]">
                {LAST_PROVIDER_HINT[lastProvider]}
              </Text>
            ) : null}

            {/* Primary: Apple on iOS (Apple requires it alongside Google and
                nearly everyone has an Apple ID); Google on web. Email is a
                fallback behind a link so the first screen is two choices. */}
            {appleAvailable ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={12}
                style={{ width: '100%', height: 46, marginBottom: 12 }}
                onPress={handleApple}
              />
            ) : null}

            <Pressable
              onPress={handleGoogle}
              disabled={loading}
              className={
                appleAvailable
                  ? 'flex-row items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-3 active:opacity-80 disabled:opacity-50'
                  : 'flex-row items-center justify-center rounded-xl bg-white px-4 py-3 active:opacity-80 disabled:opacity-50'
              }
            >
              <Text className={appleAvailable ? 'text-base font-semibold text-[#F2F2F5]' : 'text-base font-semibold text-gray-800'}>
                Continue with Google
              </Text>
            </Pressable>

            {!showEmail ? (
              <Pressable onPress={() => setShowEmail(true)} className="mt-5 py-1 active:opacity-70">
                <Text className="text-center text-xs text-[#8E8E98]">
                  Use email instead
                </Text>
              </Pressable>
            ) : (
              <>
                <View className="my-5 flex-row items-center">
                  <View className="h-px flex-1 bg-white/10" />
                  <Text className="mx-3 text-xs text-[#52525C]">or</Text>
                  <View className="h-px flex-1 bg-white/10" />
                </View>

                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Email"
                  placeholderTextColor="#52525C"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  // text-[16px] not text-base: a lineHeight on an iOS TextInput
                  // clips descenders (p, g) until the field re-lays out.
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]"
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password"
                  placeholderTextColor="#52525C"
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="password"
                  className="mt-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]"
                />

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
              </>
            )}

            {error ? <Text className="mt-3 text-sm text-red-400">{error}</Text> : null}
            {info ? <Text className="mt-3 text-sm text-emerald-400">{info}</Text> : null}
          </View>

          {Platform.OS === 'web' ? (
            <Pressable
              onPress={() => Linking.openURL(APP_STORE_URL)}
              className="mt-6 flex-row items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 active:opacity-70">
              <Apple size={14} color="#F2F2F5" strokeWidth={0} fill="#F2F2F5" />
              <Text className="text-sm text-[#F2F2F5]">Get the iOS app</Text>
            </Pressable>
          ) : null}

        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
