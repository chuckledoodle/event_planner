import { createClient } from '@supabase/supabase-js'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

// Universal storage: SecureStore on native (keychain / Keystore-backed),
// localStorage on web. Supabase auth uses this for session persistence.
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
