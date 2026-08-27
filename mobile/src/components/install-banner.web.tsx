// Device-aware "use the app instead" nudge, shown at the top of the web app.
// Web-only (native counterpart is a null stub). Dismissible, remembered per
// browser. Tailors the message + action to the device:
//   - phone browser  -> "get the app" (App Store link once live, else /get-app)
//   - desktop        -> "get it on your phone" -> the /get-app QR page
//
// We steer people to the native app (push notifications, native map, faster)
// while keeping the web app a usable option.

import { useRouter } from 'expo-router';
import { Apple, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { APP_STORE_IS_PLACEHOLDER, APP_STORE_URL } from '@/lib/app-store';

const DISMISS_KEY = 'atlas-install-banner-dismissed';

function isMobileWeb(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
}

export default function InstallBanner() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = globalThis.localStorage?.getItem(DISMISS_KEY) === '1';
    } catch {
      /* storage blocked — show the banner */
    }
    setMobile(isMobileWeb());
    setShow(!dismissed);
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try {
      globalThis.localStorage?.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
    setShow(false);
  };

  const onCta = () => {
    // Phone with a live App Store listing → straight to the store. Otherwise
    // (desktop, or before the app is published) → the QR / get-app page.
    if (mobile && !APP_STORE_IS_PLACEHOLDER) {
      Linking.openURL(APP_STORE_URL);
    } else {
      router.push('/get-app');
    }
  };

  const message = mobile
    ? 'Our Atlas is better in the app — native map & alerts when friends make plans.'
    : 'Our Atlas is better on the app. Scan a code to get it on your phone.';
  const ctaLabel = mobile ? 'Get the app' : 'Get it on your phone';

  return (
    <View style={styles.bar}>
      <Apple size={16} color="#fff" strokeWidth={0} fill="#fff" />
      <Text style={styles.text} numberOfLines={1}>
        {message}
      </Text>
      <Pressable onPress={onCta} style={styles.cta}>
        <Text style={styles.ctaText}>{ctaLabel}</Text>
      </Pressable>
      <Pressable onPress={dismiss} style={styles.close} accessibilityLabel="Dismiss">
        <X size={16} color="rgba(255,255,255,0.7)" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 42,
    paddingHorizontal: 16,
    backgroundColor: '#14335e',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  text: {
    flex: 1,
    color: '#EAF1FB',
    fontSize: 13,
    fontWeight: '500',
  },
  cta: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ctaText: {
    color: '#14335e',
    fontSize: 13,
    fontWeight: '800',
  },
  close: {
    padding: 4,
  },
});
