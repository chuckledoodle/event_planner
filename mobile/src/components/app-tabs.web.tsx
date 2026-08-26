// Web (app) shell. The native app-tabs.tsx uses NativeTabs (iOS/Android only);
// on web we render the shared top nav + the active (app) screen below it via a
// Slot. The nav lives in WebNavBar so the same bar can also render on the
// public legal pages (outside this group).

import { Slot } from 'expo-router';
import { View } from 'react-native';

import InstallBanner from './install-banner';
import WebNavBar from './web-nav-bar';

export default function AppTabs() {
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <InstallBanner />
      <WebNavBar />
      <View style={{ flex: 1, minHeight: 0 }}>
        <Slot />
      </View>
    </View>
  );
}
