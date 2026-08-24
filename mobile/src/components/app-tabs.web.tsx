// Web tab bar (Expo Web target). The native app-tabs.tsx uses NativeTabs
// (expo-router/unstable-native-tabs), which is iOS/Android-only — so web needs
// its own shell. Mirrors the native tab set (Atlas / Discover / My Plans /
// Profile) using expo-router/ui's headless Tabs, styled as a dark bottom bar.

import { type Href } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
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
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList style={styles.bar}>
        {TAB_DEFS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
            <TabButton def={t} badge={badgeFor(t.name)} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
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
    <Pressable {...props} style={styles.tab}>
      <View>
        <Icon size={22} color={color} strokeWidth={isFocused ? 2.4 : 2} />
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
  bar: {
    flexDirection: 'row',
    backgroundColor: BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
    paddingBottom: 6,
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
  badge: {
    position: 'absolute',
    top: -5,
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
