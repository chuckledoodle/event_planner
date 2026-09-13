import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import * as Device from 'expo-device'
import * as SecureStore from 'expo-secure-store'
import { AppState, Platform } from 'react-native'

// Universal storage: SecureStore on native (keychain / Keystore-backed),
// localStorage on web. Supabase auth uses this for session persistence.
//
// Dev builds on the iOS Simulator: Xcode ad-hoc-signs simulator apps without
// a usable keychain entitlement, so every SecureStore call throws -34018 and
// the app would hang on a blank screen. Those builds (and only those: never a
// device, never release) keep the session in AsyncStorage instead.
const simulatorDevBuild = __DEV__ && Platform.OS !== 'web' && !Device.isDevice
const storage = Platform.OS === 'web'
  ? {
      getItem: (key: string) => Promise.resolve(globalThis.localStorage?.getItem(key) ?? null),
      setItem: (key: string, value: string) => {
        globalThis.localStorage?.setItem(key, value)
        return Promise.resolve()
      },
      removeItem: (key: string) => {
        globalThis.localStorage?.removeItem(key)
        return Promise.resolve()
      },
    }
  : simulatorDevBuild
    ? {
        getItem: (key: string) => AsyncStorage.getItem(key),
        setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
        removeItem: (key: string) => AsyncStorage.removeItem(key),
      }
    : {
        getItem: (key: string) => SecureStore.getItemAsync(key),
        setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
        removeItem: (key: string) => SecureStore.deleteItemAsync(key),
      }

const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
if (!url || !anonKey) {
  throw new Error('EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY missing from .env.local')
}

export const supabase = createClient(url, anonKey, {
  auth: {
    storage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web', // web OAuth callback
    flowType: 'pkce', // required for mobile OAuth deep-link callback
  },
})

// The token-refresh timer only runs while the app is in the foreground (RN
// suspends timers in the background). Supabase's React Native guidance: tell
// the client when the app comes back so it refreshes promptly instead of
// firing requests with a stale token. Added 2026-09-13 after a foregrounded
// screen came up empty on a failed request.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}
