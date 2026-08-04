import { Stack } from 'expo-router';

// Public routes for unauthenticated users. No bottom tabs, no chrome —
// each auth screen renders full-bleed.
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
