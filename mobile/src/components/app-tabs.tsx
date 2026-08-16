import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useIncomingFriendRequestCount } from '@/lib/friend-requests';
import { useUnreadShareCount } from '@/lib/shared-events';

// Tab order (left to right): Atlas → Discover → My Plans → Profile.
// Each tab's icon uses an SF Symbol on iOS (native + scales cleanly with the
// system tab bar) with the old home.png as a fallback src for other targets.
// - Atlas: `person.3.fill` — communal, "your people on the map"
// - Discover: `sparkles` — featured / curated events
// - My Plans: `calendar` — literal
// - Profile: `person.crop.circle.fill` — standard identity icon
export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];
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
        <NativeTabs.Trigger.Label>Atlas</NativeTabs.Trigger.Label>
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

      {/* Center-tab "+" — routes to a stub that opens the create sheet from
          any tab and bounces back. See app/(app)/create.tsx. */}
      <NativeTabs.Trigger name="create">
        <NativeTabs.Trigger.Label>Create</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="plus.circle.fill"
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
