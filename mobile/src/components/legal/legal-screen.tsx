// Shared chrome for the public legal pages (privacy / terms / support).
// Universal RN primitives so it renders on Expo Web (where the App Store
// reviewer visits the URL) and native alike. Kept plain — no auth chrome.

import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Linking, Platform, Pressable, ScrollView, Text, View, type TextStyle } from 'react-native';

import WebNavBar from '@/components/web-nav-bar';

const BRAND = '#3B7DD8';

export function LegalScreen({
  title,
  lastUpdated,
  children,
}: {
  title: string;
  lastUpdated?: string;
  children: React.ReactNode;
}) {
  // WebNavBar renders the app's top nav on web (so users can navigate away
  // from a legal page) and is a no-op on native. On native the page has no
  // header, so when it was pushed from inside the app (Settings → Help)
  // show a Back link; a cold deep link has nothing to go back to.
  const router = useRouter();
  const showBack = Platform.OS !== 'web' && router.canGoBack();
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <WebNavBar />
      <ScrollView
        style={{ flex: 1, backgroundColor: '#0A1522' }}
        contentContainerStyle={{ paddingVertical: 48, paddingHorizontal: 24 }}>
        <View className="w-full max-w-2xl self-center">
          {showBack ? (
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back"
              className="mb-4 flex-row items-center gap-1 self-start active:opacity-70">
              <ChevronLeft size={18} color={BRAND} />
              <Text style={{ color: BRAND }} className="text-sm font-medium">Back</Text>
            </Pressable>
          ) : null}
          <Text className="text-3xl font-bold text-[#F2F2F5]">{title}</Text>
          {lastUpdated ? (
            <Text className="mt-2 text-xs text-[#52525C]">Last updated {lastUpdated}</Text>
          ) : null}
          <View className="mt-8">{children}</View>
        </View>
      </ScrollView>
    </View>
  );
}

/** Body paragraph. */
export function P({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return (
    <Text className="mt-4 text-sm leading-6 text-[#8E8E98]" style={style}>
      {children}
    </Text>
  );
}

/** Section heading. */
export function H2({ children }: { children: React.ReactNode }) {
  return <Text className="mt-8 text-base font-semibold text-[#F2F2F5]">{children}</Text>;
}

/** Emphasised inline text (renders as a bold light span). */
export function Em({ children }: { children: React.ReactNode }) {
  return <Text className="font-semibold text-[#F2F2F5]">{children}</Text>;
}

/** Bulleted list item, optional bold lead-in label. */
export function Bullet({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <View className="mt-2 flex-row pr-2">
      <Text className="text-sm leading-6 text-[#8E8E98]">•　</Text>
      <Text className="flex-1 text-sm leading-6 text-[#8E8E98]">
        {label ? <Em>{label} </Em> : null}
        {children}
      </Text>
    </View>
  );
}

/** Tappable email address that opens the mail client. Inline-composable
 *  (a Text with onPress) so it can live inside a <P>. */
export function MailLink({ email }: { email: string }) {
  return (
    <Text style={{ color: BRAND }} onPress={() => Linking.openURL(`mailto:${email}`)}>
      {email}
    </Text>
  );
}
