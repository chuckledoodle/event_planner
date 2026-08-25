// Web tab bar (Expo Web target). The native app-tabs.tsx uses NativeTabs
// (expo-router/unstable-native-tabs), iOS/Android only — so web gets its own
// shell. On web the tabs live at the TOP (standard web paradigm) as a
// horizontal nav; the screen fills below via a flex column so the map/content
// gets a definite height (Leaflet needs one to size correctly).
//
// TabList + TabSlot must be DIRECT children of <Tabs> (the navigator discovers
// screens from them) — so the top bar is built with TabList `asChild` + a
// custom container, not by wrapping TabList/TabSlot in a View.

import { type Href } from 'expo-router';
import {
  Tabs, TabList, TabSlot, TabTrigger,
  type TabListProps, type TabTriggerSlotProps,
} from 'expo-router/ui';
import { Calendar, Sparkles, User, Users, type LucideIcon } from 'lucide-react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useIncomingFriendRequestCount } from '@/lib/friend-requests';
import { useUnreadShareCount } from '@/lib/shared-events';

const BG = '#080D16';
const BORDER = 'rgba(255,255,255,0.08)';
const ACTIVE = '#F2F2F5';
const INACTIVE = '#8E8E98';
const BADGE = '#3B7DD8';

type TabDef = { name: string; href: Href; label: string; icon: LucideIcon };

const TAB_DEFS: TabDef[] = [
  { name: 'atlas', href: '/', label: 'Atlas', icon: Users },
  { name: 'discover', href: '/discover', label: 'Discover', icon: Sparkles },
  { name: 'my-plans', href: '/my-plans', label: 'My Plans', icon: Calendar },
  { name: 'profile', href: '/profile', label: 'Profile', icon: User },
];

export default function AppTabs() {
  const unreadShares = useUnreadShareCount();
  const pendingFriendReqs = useIncomingFriendRequestCount();
  const badgeFor = (name: string): string | undefined => {
    const n = name === 'my-plans' ? unreadShares : name === 'profile' ? pendingFriendReqs : 0;
    return n > 0 ? (n > 99 ? '99+' : String(n)) : undefined;
  };

  return (
    <Tabs style={styles.root}>
      <TabList asChild>
        <TopBar>
          {TAB_DEFS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton def={t} badge={badgeFor(t.name)} />
            </TabTrigger>
          ))}
        </TopBar>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

// Custom top-nav container. Receives the TabTriggers as `children` (via
// TabList asChild) and lays them out in a horizontal bar with a brand mark.
function TopBar({ children, ...props }: TabListProps) {
  return (
    <View {...props} style={styles.bar}>
      <Text style={styles.brand}>ATLAS</Text>
      <View style={styles.tabRow}>{children}</View>
    </View>
  );
}

function TabButton({
  def,
  badge,
  isFocused,
  ...props
}: TabTriggerSlotProps & { def: TabDef; badge?: string }) {
  const color = isFocused ? ACTIVE : INACTIVE;
  const Icon = def.icon;
  return (
    <Pressable {...props} style={[styles.tab, isFocused && styles.tabActive]}>
      <View>
        <Icon size={18} color={color} strokeWidth={isFocused ? 2.4 : 2} />
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, { color }]}>{def.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    paddingHorizontal: 16,
    gap: 20,
    backgroundColor: BG,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  brand: {
    color: ACTIVE,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 3,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  slot: {
    flex: 1,
    minHeight: 0,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: BADGE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '700',
  },
});
