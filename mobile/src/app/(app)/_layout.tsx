import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';

// Protected shell for authed users. Renders the bottom-tab nav + splash overlay.
// AuthGate in the root layout redirects unauthed users away before this mounts.
export default function AppLayout() {
  return (
    <>
      <AnimatedSplashOverlay />
      <AppTabs />
    </>
  );
}
