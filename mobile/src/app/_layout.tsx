import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Slot, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { PostHogProvider } from 'posthog-react-native';
import { useEffect } from 'react';
import { useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Sentry from '@sentry/react-native';

import '../global.css';

import { EventSheetProvider } from '@/components/events/event-sheet-provider';
import { FriendSheetProvider } from '@/components/friends/friend-sheet-provider';
import { AuthProvider, isProfileComplete, useSession } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN
if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    tracesSampleRate: __DEV__ ? 0 : 0.2,
  })
}

const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST

// Segment-aware redirect: kicks unauthed users to /login, authed users into
// the app shell. Runs on every session/segment change; keeps navigation
// declarative rather than requiring every screen to check auth manually.
function AuthGate() {
  const { session, profile, loading } = useSession();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    SplashScreen.hideAsync().catch(() => {});

    const inAuthGroup = segments[0] === '(auth)';
    const onOnboarding = segments[1] === 'onboarding';
    const email = session?.user.email ?? '';
    const complete = profile ? isProfileComplete(profile.name, email) : false;

    if (!session) {
      if (!inAuthGroup) router.replace('/(auth)/login');
      return;
    }

    // Signed in but profile not yet loaded — wait for the fetch to land before
    // deciding whether to route to onboarding.
    if (!profile) return;

    if (!complete && !onOnboarding) {
      router.replace('/(auth)/onboarding');
    } else if (complete && inAuthGroup) {
      router.replace('/(app)');
    }
  }, [session, profile, loading, segments, router]);

  if (loading) return <View className="flex-1 bg-[#080D16]" />;
  return <Slot />;
}

function RootLayout() {
  const colorScheme = useColorScheme();
  const tree = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AuthProvider>
          <EventSheetProvider>
            <FriendSheetProvider>
              <AuthGate />
            </FriendSheetProvider>
          </EventSheetProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );

  if (!POSTHOG_KEY) return tree;
  return (
    <PostHogProvider
      apiKey={POSTHOG_KEY}
      options={{ host: POSTHOG_HOST, captureAppLifecycleEvents: true }}
    >
      {tree}
    </PostHogProvider>
  );
}

export default Sentry.wrap(RootLayout);
