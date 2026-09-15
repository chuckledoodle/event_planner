// Profile tab hosts a stack so pages pushed from it (Help & support) keep
// the bottom tab bar on native. index.tsx is the Profile screen itself.
import { Stack } from 'expo-router';

export default function ProfileStackLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
