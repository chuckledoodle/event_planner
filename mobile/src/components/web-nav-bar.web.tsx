// Shared web top nav (Expo Web). Rendered by the (app) shell AND at the top of
// the public legal pages, so users can navigate the app from anywhere. Uses
// plain router links + usePathname for active state (not the tab navigator),
// which lets it live outside the (app) group. Native counterpart is a null
// stub (web-nav-bar.tsx).
//
// Layout: [Our Atlas wordmark] [nav links] [Get-the-app CTA] …spacer…
// [Legal dropdown].

import { type Href, usePathname, useRouter } from 'expo-router';
import { Apple, Calendar, ChevronDown, Heart, Sparkles, User, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { APP_STORE_URL } from '@/lib/app-store';
import { useSession } from '@/lib/auth';
import { useDatingModeEnabled } from '@/lib/dating-profile';
import { useIncomingFriendRequestCount } from '@/lib/friend-requests';
import { useUnreadShareCount } from '@/lib/shared-events';

const BG = '#080D16';
const BORDER = 'rgba(255,255,255,0.08)';
const ACTIVE = '#F2F2F5';
const INACTIVE = '#8E8E98';
const BRAND = '#3B7DD8';
const BADGE = '#3B7DD8';

type NavDef = { href: Href; label: string; icon: LucideIcon };

// Date sits between Discover and My Plans and only renders while the
// user's Discover Date mode is on.
const DATE_NAV: NavDef = { href: '/date', label: 'Date', icon: Heart };
const NAV: NavDef[] = [
  { href: '/', label: 'Friends', icon: Users },
  { href: '/discover', label: 'Discover', icon: Sparkles },
  DATE_NAV,
  { href: '/my-plans', label: 'My Plans', icon: Calendar },
  { href: '/profile', label: 'Profile', icon: User },
];

const LEGAL_LINKS: { label: string; path: Href }[] = [
  { label: 'Privacy Policy', path: '/privacy' },
  { label: 'Terms of Service', path: '/terms' },
  { label: 'Support', path: '/support' },
];

export default function WebNavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const unreadShares = useUnreadShareCount();
  const pendingFriendReqs = useIncomingFriendRequestCount();
  const { session } = useSession();
  const datingEnabled = useDatingModeEnabled(session?.user.id);
  const nav = datingEnabled ? NAV : NAV.filter((n) => n !== DATE_NAV);

  const badgeFor = (href: string): string | undefined => {
    const n = href === '/my-plans' ? unreadShares : href === '/profile' ? pendingFriendReqs : 0;
    return n > 0 ? (n > 99 ? '99+' : String(n)) : undefined;
  };
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <View style={styles.bar}>
      <Brand />
      <View style={styles.tabRow}>
        {nav.map((n) => (
          <NavItem
            key={String(n.href)}
            def={n}
            active={isActive(String(n.href))}
            badge={badgeFor(String(n.href))}
            onPress={() => router.push(n.href)}
          />
        ))}
      </View>
      <GetAppButton />
      <View style={{ flex: 1 }} />
      <LegalDropdown />
    </View>
  );
}

function Brand() {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push('/')} style={styles.brandRow}>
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
    </Pressable>
  );
}

function NavItem({
  def,
  active,
  badge,
  onPress,
}: {
  def: NavDef;
  active: boolean;
  badge?: string;
  onPress: () => void;
}) {
  const color = active ? ACTIVE : INACTIVE;
  const Icon = def.icon;
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <View>
        <Icon size={18} color={color} strokeWidth={active ? 2.4 : 2} />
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

function GetAppButton() {
  const router = useRouter();
  // Phone browser → straight to the App Store; desktop → the QR page.
  const onPress = () => {
    const onPhone = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (onPhone) window.location.href = APP_STORE_URL;
    else router.push('/get-app');
  };
  return (
    <Pressable onPress={onPress} style={styles.iosBtn}>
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

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    paddingHorizontal: 16,
    gap: 18,
    backgroundColor: BG,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
    zIndex: 30,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandIcon: { width: 26, height: 26, borderRadius: 7 },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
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
