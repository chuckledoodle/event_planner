// Web tab bar (Expo Web target). The native app-tabs.tsx uses NativeTabs
// (expo-router/unstable-native-tabs), iOS/Android only — so web gets its own
// shell. Tabs live at the TOP (standard web paradigm); the screen fills below
// via a flex column so the map/content gets a definite height.
//
// Layout: [Our Atlas wordmark] [tab triggers] [Get-the-app CTA] …spacer…
// [Legal dropdown]. TabList + TabSlot must be DIRECT children of <Tabs> (the
// navigator discovers screens from them), so the bar is built with TabList
// `asChild` + a custom container.

import { type Href, useRouter } from 'expo-router';
import {
  Tabs, TabList, TabSlot, TabTrigger,
  type TabListProps, type TabTriggerSlotProps,
} from 'expo-router/ui';
import { Apple, Calendar, ChevronDown, Sparkles, User, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useIncomingFriendRequestCount } from '@/lib/friend-requests';
import { useUnreadShareCount } from '@/lib/shared-events';

const BG = '#080D16';
const BORDER = 'rgba(255,255,255,0.08)';
const ACTIVE = '#F2F2F5';
const INACTIVE = '#8E8E98';
const BRAND = '#3B7DD8';
const BADGE = '#3B7DD8';

type TabDef = { name: string; href: Href; label: string; icon: LucideIcon };

const TAB_DEFS: TabDef[] = [
  { name: 'atlas', href: '/', label: 'Atlas', icon: Users },
  { name: 'discover', href: '/discover', label: 'Discover', icon: Sparkles },
  { name: 'my-plans', href: '/my-plans', label: 'My Plans', icon: Calendar },
  { name: 'profile', href: '/profile', label: 'Profile', icon: User },
];

const LEGAL_LINKS: { label: string; path: Href }[] = [
  { label: 'Privacy Policy', path: '/privacy' },
  { label: 'Terms of Service', path: '/terms' },
  { label: 'Support', path: '/support' },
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

// Custom top-nav container. Receives the TabTriggers as `children` (TabList
// asChild). The Get-the-app CTA sits immediately after the tabs; the Legal
// dropdown is pushed to the far right by the spacer.
function TopBar({ children, ...props }: TabListProps) {
  return (
    <View {...props} style={styles.bar}>
      <Brand />
      <View style={styles.tabRow}>{children}</View>
      <GetAppButton />
      <View style={{ flex: 1 }} />
      <LegalDropdown />
    </View>
  );
}

// Playful gradient wordmark + app icon.
function Brand() {
  return (
    <View style={styles.brandRow}>
      <Image source={require('@/assets/images/icon.png')} style={styles.brandIcon} />
      <span
        style={{
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: 0.3,
          fontFamily: 'system-ui, -apple-system, sans-serif',
          backgroundImage: 'linear-gradient(92deg, #5b9bf0 0%, #a855f7 52%, #ec4899 100%)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          whiteSpace: 'nowrap',
        }}>
        Our Atlas
      </span>
    </View>
  );
}

function GetAppButton() {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push('/get-app')} style={styles.iosBtn}>
      <Apple size={16} color="#fff" strokeWidth={0} fill="#fff" />
      <Text style={styles.iosBtnText}>Get the iOS App!</Text>
    </Pressable>
  );
}

function LegalDropdown() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const go = (path: Href) => {
    setOpen(false);
    router.push(path);
  };
  return (
    <View style={{ position: 'relative' }}>
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.legalBtn}>
        <Text style={styles.legalBtnText}>Legal</Text>
        <ChevronDown size={15} color={INACTIVE} />
      </Pressable>
      {open ? (
        <>
          {/* Full-viewport catcher closes the menu on any outside click. */}
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <View style={styles.menu}>
            {LEGAL_LINKS.map((item) => (
              <Pressable key={String(item.path)} onPress={() => go(item.path)} style={styles.menuItem}>
                <Text style={styles.menuItemText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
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
  root: { flex: 1, minHeight: 0 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    paddingHorizontal: 16,
    gap: 18,
    backgroundColor: BG,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
    zIndex: 30, // keep the bar (and the Legal menu) above the screen below
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandIcon: { width: 26, height: 26, borderRadius: 7 },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slot: { flex: 1, minHeight: 0 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabActive: { backgroundColor: 'rgba(255,255,255,0.06)' },
  label: { fontSize: 14, fontWeight: '600' },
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
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },

  // Prominent "Get the iOS App!" CTA — the only filled element in the bar, with
  // a glow so it stands out from the ghost tabs.
  iosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: BRAND,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    boxShadow: '0 0 0 3px rgba(59,125,216,0.25), 0 2px 10px rgba(59,125,216,0.45)',
  },
  iosBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },

  legalBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  legalBtnText: { color: INACTIVE, fontSize: 14, fontWeight: '600' },
  menu: {
    position: 'absolute',
    top: 42,
    right: 0,
    minWidth: 180,
    backgroundColor: '#0F1523',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    paddingVertical: 6,
    zIndex: 50,
    boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
  },
  menuItem: { paddingHorizontal: 14, paddingVertical: 10 },
  menuItemText: { color: '#E5E7EB', fontSize: 13, fontWeight: '500' },
});
