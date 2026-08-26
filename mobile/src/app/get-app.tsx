import { useRouter } from 'expo-router';
import { Apple, ArrowLeft } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, Pressable, Text, View } from 'react-native';

// TODO: swap in the real App Store URL once the app is published (the numeric
// App ID is assigned by App Store Connect). Until then the QR/link target is a
// placeholder and won't resolve to a live listing.
const APP_STORE_URL = 'https://apps.apple.com/app/our-atlas/id0000000000';

const IS_PLACEHOLDER = APP_STORE_URL.includes('id0000000000');

export default function GetAppScreen() {
  const router = useRouter();
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    QRCode.toDataURL(APP_STORE_URL, {
      width: 220,
      margin: 1,
      color: { dark: '#0A1522', light: '#ffffff' },
    })
      .then(setQr)
      .catch(() => {});
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#0A1522', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Pressable
        onPress={() => router.replace('/')}
        style={{ position: 'absolute', top: 20, left: 20, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <ArrowLeft size={18} color="#8E8E98" />
        <Text style={{ color: '#8E8E98', fontSize: 14 }}>Back to Atlas</Text>
      </Pressable>

      <View style={{ alignItems: 'center', maxWidth: 460 }}>
        <View
          style={{
            width: 56, height: 56, borderRadius: 14, backgroundColor: '#3B7DD8',
            alignItems: 'center', justifyContent: 'center', marginBottom: 20,
          }}>
          <Apple size={30} color="#fff" fill="#fff" />
        </View>

        <Text style={{ color: '#F2F2F5', fontSize: 26, fontWeight: '800', textAlign: 'center' }}>
          Get Our Atlas for iPhone
        </Text>
        <Text style={{ color: '#8E8E98', fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10 }}>
          The app is the best way to use Atlas — push notifications when friends make plans, a
          native map, and it&apos;s faster than the web. Scan the code with your iPhone camera.
        </Text>

        <View style={{ marginTop: 28, padding: 16, backgroundColor: '#fff', borderRadius: 20 }}>
          {qr ? (
            <Image source={{ uri: qr }} style={{ width: 220, height: 220 }} />
          ) : (
            <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator color="#0A1522" />
            </View>
          )}
        </View>

        <Pressable
          onPress={() => Linking.openURL(APP_STORE_URL)}
          style={{
            marginTop: 24, flexDirection: 'row', alignItems: 'center', gap: 8,
            backgroundColor: '#3B7DD8', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12,
          }}>
          <Apple size={18} color="#fff" fill="#fff" />
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>Open in the App Store</Text>
        </Pressable>

        {IS_PLACEHOLDER ? (
          <Text style={{ color: '#52525C', fontSize: 11, marginTop: 16, textAlign: 'center' }}>
            (Coming soon — App Store link is a placeholder until the app is published.)
          </Text>
        ) : null}
      </View>
    </View>
  );
}
