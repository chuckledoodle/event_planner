// Your profile link + QR. Share it anywhere, or show the QR in person --
// the iPhone camera opens the Universal Link straight into the app.
//
// Deliberately minimal (2026-09-08): no on/off switch, no rotation. Both
// still exist server-side (profile_links.enabled, rotate_profile_code) and
// can return as JS-only changes if abuse ever shows up.

import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { getOrCreateProfileCode, profileUrl } from '@/lib/friend-discovery';

export default function ProfileLinkCard() {
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getOrCreateProfileCode().then((c) => {
      if (!cancelled) setCode(c);
    });
    return () => { cancelled = true; };
  }, []);

  const url = code ? profileUrl(code) : null;

  async function copy() {
    if (!url) return;
    await Clipboard.setStringAsync(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function share() {
    if (!url) return;
    try {
      await Share.share({ message: `Find me on Our Atlas: ${url}`, url });
    } catch {
      // user dismissed
    }
  }

  if (!url) {
    return (
      <View className="items-center rounded-2xl border border-white/10 bg-[#0F1523] py-8">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  return (
    <View className="rounded-2xl border border-white/10 bg-[#0F1523] p-5">
      <View className="items-center">
        <View className="rounded-xl bg-white p-3">
          <QRCode value={url} size={150} backgroundColor="#FFFFFF" color="#080D16" />
        </View>
        <Text className="mt-3 text-xs text-[#8E8E98]" selectable numberOfLines={1}>{url}</Text>
      </View>

      <View className="mt-4 flex-row gap-2">
        <Pressable onPress={copy} className="flex-1 items-center rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 active:opacity-70">
          <Text className="text-sm font-medium text-[#F2F2F5]">{copied ? 'Copied' : 'Copy link'}</Text>
        </Pressable>
        <Pressable onPress={share} className="flex-1 items-center rounded-xl bg-[#3B7DD8] px-4 py-2.5 active:opacity-80">
          <Text className="text-sm font-semibold text-white">Share</Text>
        </Pressable>
      </View>
    </View>
  );
}
