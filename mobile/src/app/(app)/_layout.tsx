import AppTabs from '@/components/app-tabs';
import { useLastSeen } from '@/hooks/use-last-seen';
import { useSession } from '@/lib/auth';

// Protected shell for authed users. Renders the bottom-tab nav.
// AuthGate in the root layout redirects unauthed users away before this
// mounts, and root layout's AuthGate handles SplashScreen.hideAsync().
// Also the one place last_seen_at gets stamped (mounts only while signed in).
export default function AppLayout() {
  const { session } = useSession();
  useLastSeen(session?.user.id);
  return <AppTabs />;
}
