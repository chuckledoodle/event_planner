import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { PostHogProvider } from 'posthog-react-native';
import { useColorScheme } from 'react-native';
import * as Sentry from '@sentry/react-native';

import '../global.css';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';

SplashScreen.preventAutoHideAsync();

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN
if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    // 20% traces sampled in prod; disabled in dev to keep noise low.
    tracesSampleRate: __DEV__ ? 0 : 0.2,
    // Errors are always captured regardless of tracesSampleRate.
  })
}

const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST

function TabLayout() {
  const colorScheme = useColorScheme();
  const app = (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );

  if (!POSTHOG_KEY) return app;
  return (
    <PostHogProvider
      apiKey={POSTHOG_KEY}
      options={{ host: POSTHOG_HOST, captureAppLifecycleEvents: true }}
    >
      {app}
    </PostHogProvider>
  );
}

export default Sentry.wrap(TabLayout);
