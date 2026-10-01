import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { Colors } from '@/constants/theme';
import { useSession } from '@/lib/auth';
import { useDatingModeEnabled } from '@/lib/dating-profile';
import { useIncomingFriendRequestCount } from '@/lib/friend-requests';
import { useUnreadShareCount } from '@/lib/shared-events';

// Tab order (left to right): Friends → Discover → [Date] → My Plans → Profile.
// Date only shows while the user's Discover Date mode is on (`hidden` otherwise).
// Each tab's icon uses an SF Symbol on iOS (native + scales cleanly with the
// system tab bar) with the old home.png as a fallback src for other targets.
// - Friends: `person.3.fill` — communal, "your people on the map"
// - Discover: `sparkles` — featured / curated events
// - Date: `heart.fill` — Discover Date deck
// - My Plans: `calendar` — literal
// - Profile: `person.crop.circle.fill` — standard identity icon
//
// Colorway: tab bar tracks the SCREEN theme, not the iOS system appearance.
// All four tab screens are dark-themed (bg #080D16), so the tab bar is
// always dark. Previous version keyed off useColorScheme() which flipped
// light↔dark whenever iOS auto-mode toggled at sunset — mismatching the
// hardcoded-dark screens. If a light-themed screen is ever added, wire
// this back through a per-screen theme signal, not the system setting.
export default function AppTabs() {
  const colors = Colors.dark;
  const { session } = useSession();
  const datingEnabled = useDatingModeEnabled(session?.user.id);
  const unreadShares = useUnreadShareCount();
  const pendingFriendReqs = useIncomingFriendRequestCount();
  // iOS caps native tab badges visually — show "99+" for anything over 99.
  const shareBadge = unreadShares > 0 ? (unreadShares > 99 ? '99+' : String(unreadShares)) : undefined;
  const profileBadge = pendingFriendReqs > 0 ? (pendingFriendReqs > 99 ? '99+' : String(pendingFriendReqs)) : undefined;

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Friends</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="person.3.fill"
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="discover">
        <NativeTabs.Trigger.Label>Discover</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="sparkles"
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="date" hidden={!datingEnabled}>
        <NativeTabs.Trigger.Label>Date</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="heart.fill"
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="my-plans">
        <NativeTabs.Trigger.Label>My Plans</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="calendar"
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
        {shareBadge ? <NativeTabs.Trigger.Badge>{shareBadge}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="person.crop.circle.fill"
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
        {profileBadge ? <NativeTabs.Trigger.Badge>{profileBadge}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
