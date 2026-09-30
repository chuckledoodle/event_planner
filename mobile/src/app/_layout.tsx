import { DarkTheme, DefaultTheme, Slot, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { PostHogProvider } from 'posthog-react-native';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Text, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Sentry from '@sentry/react-native';

import '../global.css';

import StartupSplash from '@/components/startup-splash';
import { useEventSheet } from '@/components/events/event-sheet-context';
import { SheetsProvider } from '@/components/sheets-provider';
import { takePendingEventOpen } from '@/lib/pending-event-open';
import { AuthProvider, isProfileComplete, useSession } from '@/lib/auth';
import {
  clearNotificationTap,
  registerPushToken,
  setBadgeCount,
  useNotificationTap,
} from '@/lib/push-notifications';
import { useUnreadShareCount } from '@/lib/shared-events';

SplashScreen.preventAutoHideAsync();

// Module-level so the startup splash shows once per cold start only —
// backgrounding + resuming should not replay it. Native only: on the web
// it reads as a stray animation on every page load, so it is skipped.
let didPlaySplash = Platform.OS === 'web';

// Top-level route segments reachable without authentication. 'auth' covers the
// web OAuth landing route (/auth/callback), which must not be bounced to /login
// while the PKCE code exchange is in flight.
// 'invite' and 'p' are share-link landing pages: signed-out web visitors must
// see the inviter / profile before being asked to install or sign in.
const PUBLIC_SEGMENTS = ['privacy', 'terms', 'support', 'auth', 'get-app', 'invite', 'p', 'events'];

// Hardened init: if Sentry or PostHog throw at startup, the app should still
// launch. Standalone (preview / production) builds are much stricter than the
// dev client — an unhandled exception during a native-module init call kills
// the app entirely. Wrapping these prevents that.

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN
let sentryOk = false;
if (SENTRY_DSN) {
  try {
    Sentry.init({
      dsn: SENTRY_DSN,
      tracesSampleRate: __DEV__ ? 0 : 0.2,
    })
    sentryOk = true;
  } catch (e) {
    console.warn('[init] Sentry.init failed:', e);
  }
}

const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST

// Boundary for the top of the tree. Any render-time error in providers
// (Sentry, PostHog, gesture handler, etc.) falls back to a minimal shell
// with the error text on-screen so we can *see* what killed the app in
// preview / production builds where Console.app + Sentry may not have the
// error.
class RootBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) {
    console.error('[RootBoundary] caught:', err);
    if (sentryOk) {
      try { Sentry.captureException(err); } catch { /* swallow */ }
    }
  }
  render() {
    if (this.state.err) {
      return (
        <View style={{ flex: 1, backgroundColor: '#080D16', padding: 24, paddingTop: 80 }}>
          <Text style={{ color: '#F2F2F5', fontSize: 18, fontWeight: '600' }}>Startup error</Text>
          <Text style={{ color: '#8E8E98', marginTop: 12, fontSize: 12 }} selectable>
            {this.state.err.name}: {this.state.err.message}
          </Text>
          <Text style={{ color: '#52525C', marginTop: 12, fontSize: 10 }} selectable>
            {this.state.err.stack ?? '(no stack)'}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

// Segment-aware redirect: kicks unauthed users to /login, authed users into
// the app shell. Runs on every session/segment change; keeps navigation
// declarative rather than requiring every screen to check auth manually.
function AuthGate() {
  const { session, profile, loading } = useSession();
  const segments = useSegments();
  const router = useRouter();
  const [splashDone, setSplashDone] = useState(didPlaySplash);

  useEffect(() => {
    if (loading) return;
    SplashScreen.hideAsync().catch(() => {});

    const inAuthGroup = segments[0] === '(auth)';
    const onOnboarding = segments[1] === 'onboarding';
    // Public routes reachable without a session (App Store reviewer visits the
    // legal URLs without an account).
    const isPublic = inAuthGroup || PUBLIC_SEGMENTS.includes(segments[0] ?? '');
    const email = session?.user.email ?? '';
    // Sign in with Apple hands over the name only on the first authorization;
    // login.tsx persists it then. When that didn't happen (Hide My Email +
    // a reinstall, or a 1.0.1 sign-in), the seeded name is the relay-address
    // prefix — a random string — so those users get the name step once, like
    // everyone else. Users whose Apple name was captured never see it.
    const complete = profile ? isProfileComplete(profile.name, email) : false;

    if (!session) {
      if (!isPublic) router.replace('/(auth)/login');
      return;
    }

    // Signed in but profile not yet loaded — wait for the fetch to land before
    // deciding whether to route to onboarding.
    if (!profile) return;

    // Incomplete profile → onboarding. Public routes (legal pages, /p, /invite)
    // are left alone so a signed-in visitor isn't yanked away, but the login
    // screen is NOT one of them: it sits in the (auth) group, and until
    // 2026-09-11 that made it "public" here, so a fresh email/password
    // sign-up (name still the email prefix) stayed parked on the login
    // screen forever. That was Dad's phone.
    const onLogin = inAuthGroup && !onOnboarding;
    if (!complete && !onOnboarding && (onLogin || !isPublic)) {
      router.replace('/(auth)/onboarding');
    } else if (complete && inAuthGroup) {
      // Always default to Atlas after login regardless of friend count. The
      // welcome modal on Atlas is what teaches new users about the feature set.
      router.replace('/(app)');
    }
  }, [session, profile, loading, segments, router]);

  if (loading) return <View className="flex-1 bg-[#0A1522]" />;
  return (
    <>
      <PushBridge />
      <Slot />
      {!splashDone ? (
        <StartupSplash
          onDone={() => {
            didPlaySplash = true;
            setSplashDone(true);
          }}
        />
      ) : null}
    </>
  );
}

// Ties push notifications to the app: registers the device's push token
// on sign-in, listens for taps (deep-linking to the right event / screen),
// and keeps the iOS app-icon badge synced with the unread share count.
function PushBridge() {
  const { session, profile } = useSession();
  const { openEvent } = useEventSheet();
  const unread = useUnreadShareCount();
  const router = useRouter();
  const segments = useSegments();
  const tap = useNotificationTap();
  const handledTapId = useRef<string | null>(null);

  useEffect(() => {
    if (!session || !profile) return;
    registerPushToken(session.user.id);
  }, [session, profile]);

  // Route a notification tap once the app shell is up. On a cold start the
  // tap is known before sign-in resolves and before the tabs mount, so this
  // waits for a signed-in user inside the (app) group rather than pushing
  // into a tree that isn't there yet. Each tap is handled once by id.
  useEffect(() => {
    if (!tap || !session || !profile || segments[0] !== '(app)') return;
    if (handledTapId.current === tap.id) return;
    handledTapId.current = tap.id;
    const { data } = tap;
    const type = data.type as string | undefined;
    if (type === 'share' && typeof data.eventId === 'string') {
      // Land on the Shared-with-me list, then open the event sheet over it.
      router.push({ pathname: '/(app)/my-plans', params: { tab: 'shared' } });
      openEvent(data.eventId);
    } else if (type === 'rsvp' && typeof data.eventId === 'string') {
      openEvent(data.eventId);
    } else if (type === 'friend_request' || type === 'invite_joined') {
      router.push('/(app)/profile');
    }
    clearNotificationTap();
  }, [tap, session, profile, segments, openEvent, router]);

  // Same gate for landing pages that asked for an event sheet over the map
  // (lib/pending-event-open).
  useEffect(() => {
    if (!session || !profile || segments[0] !== '(app)') return;
    const id = takePendingEventOpen();
    if (id) openEvent(id);
  }, [session, profile, segments, openEvent]);

  useEffect(() => {
    setBadgeCount(unread);
  }, [unread]);

  return null;
}

function AppTree() {
  const colorScheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AuthProvider>
          <SheetsProvider>
            <AuthGate />
          </SheetsProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function RootLayout() {
  // PostHog isolated in its own boundary so a PostHog init crash doesn't
  // block the whole app — we fall back to the tree without analytics.
  const withPostHog = POSTHOG_KEY ? (
    <PostHogProvider
      apiKey={POSTHOG_KEY}
      options={{ host: POSTHOG_HOST, captureAppLifecycleEvents: true }}
    >
      <AppTree />
    </PostHogProvider>
  ) : (
    <AppTree />
  );

  return <RootBoundary>{withPostHog}</RootBoundary>;
}

export default sentryOk ? Sentry.wrap(RootLayout) : RootLayout;
