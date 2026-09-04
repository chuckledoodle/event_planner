// Remembers the sign-in method used last, so the login screen can point the
// user back to it. Picking a different button isn't a harmless variation:
// Apple's "Hide My Email" hands back an app-scoped relay address that can
// never match an existing Google/email account, so Supabase creates a second
// account and the user lands in an empty app rather than seeing an error.

import AsyncStorage from '@react-native-async-storage/async-storage';

export type AuthProviderName = 'apple' | 'google' | 'email';

const KEY = 'last_auth_provider';

// Best-effort on both reads and writes — a missing hint is a cosmetic loss, and
// must never block signing in.
export async function rememberAuthProvider(provider: AuthProviderName) {
  try {
    await AsyncStorage.setItem(KEY, provider);
  } catch {
    // ignore
  }
}

export async function getLastAuthProvider(): Promise<AuthProviderName | null> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    return v === 'apple' || v === 'google' || v === 'email' ? v : null;
  } catch {
    return null;
  }
}
