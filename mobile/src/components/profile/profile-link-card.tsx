// Your profile link + QR. Share it anywhere, or show the QR in person --
// the iPhone camera opens the Universal Link straight into the app.
// Code is minted server-side; "Get a new link" rotates it; "Hide" keeps the
// code but makes /p/<code> resolve to nothing.

import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, Switch, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import {
  getOrCreateProfileCode,
  getProfileLinkEnabled,
  profileUrl,
  rotateProfileCode,
  setProfileLinkEnabled,
} from '@/lib/friend-discovery';

type Props = { myUserId: string };

export default function ProfileLinkCard({ myUserId }: Props) {
  const [code, setCode] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getOrCreateProfileCode(), getProfileLinkEnabled(myUserId)]).then(([c, en]) => {
      if (cancelled) return;
      setCode(c);
      setEnabled(en);
    });
    return () => { cancelled = true; };
  }, [myUserId]);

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

  async function toggle(next: boolean) {
    setEnabled(next);
    const ok = await setProfileLinkEnabled(myUserId, next);
    if (!ok) setEnabled(!next);
  }

  function confirmRotate() {
    Alert.alert('Get a new link?', 'Your current link and QR code will stop working.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New link',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          const next = await rotateProfileCode();
          setBusy(false);
          if (next) setCode(next);
        },
      },
    ]);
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
        <View className={`rounded-xl bg-white p-3 ${enabled ? '' : 'opacity-30'}`}>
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

      <View className="mt-4 flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-sm text-[#F2F2F5]">Link is {enabled ? 'on' : 'off'}</Text>
          <Text className="mt-0.5 text-xs text-[#52525C]">Turn off to make your link and QR stop working.</Text>
        </View>
        <Switch value={enabled} onValueChange={toggle} trackColor={{ true: '#3B7DD8', false: '#2A2F3A' }} />
      </View>

      <Pressable onPress={confirmRotate} disabled={busy} className="mt-3 items-center py-1 active:opacity-70 disabled:opacity-50">
        <Text className="text-xs text-[#52525C]">{busy ? 'Working…' : 'Get a new link'}</Text>
      </Pressable>
    </View>
  );
}
