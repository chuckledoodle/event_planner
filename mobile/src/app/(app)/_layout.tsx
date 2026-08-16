import AppTabs from '@/components/app-tabs';

// Protected shell for authed users. Renders the bottom-tab nav.
// AuthGate in the root layout redirects unauthed users away before this
// mounts, and root layout's AuthGate handles SplashScreen.hideAsync().
export default function AppLayout() {
  return <AppTabs />;
}
