// Session + profile context. Subscribes to Supabase auth state and fetches the
// public.users row alongside so the auth gate can enforce onboarding completeness
// without every screen having to query the profile separately.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'

import { supabase } from './supabase'

export type Profile = {
  name: string
  bio: string | null
  profile_photo_url: string | null
  is_bridge: boolean
  is_discoverable: boolean
}

type AuthContextValue = {
  session: Session | null
  profile: Profile | null
  // Set when the users-row fetch failed for a signed-in session. AuthGate
  // waits on `profile`, so without this a failed read left the user parked on
  // the login screen with no message (Dad's phone, 2026-09-10).
  profileError: string | null
  loading: boolean
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  profile: null,
  profileError: null,
  loading: true,
  refreshProfile: async () => {},
})

// A user's profile is "complete" once their name diverges from the email-prefix
// default that the handle_new_user trigger seeds. Matches the Next.js check.
export function isProfileComplete(name: string, email: string): boolean {
  const prefix = email.split('@')[0]
  return name.trim().length > 0 && name !== prefix
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Profile fetches overlap on sign-in: the auth listener starts one while a
  // caller may start another right after writing to the row. Only the most
  // recently issued fetch may set state, so a slow earlier read can't land last
  // and overwrite fresher data.
  const fetchSeq = useRef(0)

  // Right after sign-in the first read can be rejected with "JWT issued at
  // future": the auth service and the database disagree by a second or two
  // about the token's issue time. Seen on the simulator 2026-09-13; before
  // the Retry banner existed it was a silent stall on the login screen. So:
  // up to three attempts with a short pause, then the banner.
  const fetchProfile = useCallback(async (userId: string) => {
    const seq = ++fetchSeq.current
    const delays = [0, 700, 1500]
    let data: Profile | null = null
    let message: string | null = null
    for (const delay of delays) {
      if (delay) await new Promise((r) => setTimeout(r, delay))
      if (seq !== fetchSeq.current) return
      const res = await supabase
        .from('users')
        .select('name, bio, profile_photo_url, is_bridge, is_discoverable')
        .eq('id', userId)
        .maybeSingle()
      data = (res.data as Profile | null) ?? null
      message = res.error ? res.error.message : data ? null : 'Profile not found'
      if (!message) break
    }
    if (seq !== fetchSeq.current) return
    setProfile(data)
    // No row is also an error from the gate's point of view: the
    // handle_new_user trigger should have created it.
    setProfileError(message)
  }, [])

  // Resolves the user from the client, not the `session` state: callers refresh
  // straight after signing in, when that state hasn't re-rendered yet and a
  // state-based guard would silently no-op.
  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    const userId = data.session?.user.id
    if (userId) await fetchProfile(userId)
  }, [fetchProfile])

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession()
      .then(async ({ data }) => {
        if (!mounted) return
        setSession(data.session)
        if (data.session?.user.id) await fetchProfile(data.session.user.id)
        setLoading(false)
      })
      // A storage failure (keychain unavailable) used to leave `loading` true
      // forever: a blank screen with no way out. Treat it as signed out.
      .catch(() => {
        if (mounted) setLoading(false)
      })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, next) => {
      setSession(next)
      if (next?.user.id) await fetchProfile(next.user.id)
      else {
        setProfile(null)
        setProfileError(null)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [fetchProfile])

  return (
    <AuthContext.Provider value={{ session, profile, profileError, loading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useSession() {
  return useContext(AuthContext)
}
