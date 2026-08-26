import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useSession } from '@/lib/auth';

// Web OAuth landing route. On web, Supabase's detectSessionInUrl + PKCE
// (see lib/supabase) auto-exchanges the ?code= in the URL on load, so here we
// just wait for the session to appear, then hand off to AuthGate (which routes
// to onboarding or the app). Declared public in the root layout's AuthGate so
// we aren't bounced to /login while the exchange is in flight.
//
// Native never lands here in the browser — its OAuth callback is the
// atlas:// deep link handled inline in the login screen.
export default function AuthCallbackScreen() {
  const { session } = useSession();
  const router = useRouter();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (session) {
      router.replace('/');
      return;
    }
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [session, router]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#080D16', padding: 24 }}>
      <ActivityIndicator color="#8E8E98" />
      <Text style={{ color: '#8E8E98', marginTop: 16, fontSize: 13, textAlign: 'center' }}>
        {slow
          ? 'Still finishing sign-in — if this persists, return to the login page and try again.'
          : 'Signing you in…'}
      </Text>
    </View>
  );
}
