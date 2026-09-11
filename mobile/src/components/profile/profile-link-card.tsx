// Your profile link. Two buttons: Share (system share sheet) and Show QR,
// which opens the code in a modal for someone to scan with their camera.
// The raw URL is not displayed -- it's noise on this screen and the share
// sheet carries it. Deliberately minimal (2026-09-08): no on/off switch,
// no rotation; both remain server-side for later.

import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { getOrCreateProfileCode, profileUrl } from '@/lib/friend-discovery';

type Props = { myName: string };

export default function ProfileLinkCard({ myName }: Props) {
  const [code, setCode] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getOrCreateProfileCode().then((c) => {
      if (!cancelled) setCode(c);
    });
    return () => { cancelled = true; };
  }, []);

  const url = code ? profileUrl(code) : null;

  async function share() {
    if (!url) return;
    try {
      // Message only (no separate `url`): iOS would concatenate the two for
      // Copy and paste the link twice. Messages/Mail still preview a URL
      // inside the text. Same wording as the contacts invite SMS.
      await Share.share({ message: `Add me on Our Atlas: ${url}` });
    } catch {
      // user dismissed
    }
  }

  if (!url) {
    return (
      <View className="items-center rounded-2xl border border-white/10 bg-[#0F1523] py-6">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  return (
    <>
      <View className="flex-row gap-2">
        <Pressable onPress={share} className="flex-1 items-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
          <Text className="text-sm font-semibold text-white">Share my link</Text>
        </Pressable>
        <Pressable onPress={() => setQrOpen(true)} className="flex-1 items-center rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70">
          <Text className="text-sm font-medium text-[#F2F2F5]">Show QR code</Text>
        </Pressable>
      </View>

      <Modal visible={qrOpen} transparent animationType="fade" onRequestClose={() => setQrOpen(false)}>
        <Pressable onPress={() => setQrOpen(false)} className="flex-1 items-center justify-center bg-black/70 px-8">
          <Pressable onPress={(e) => e.stopPropagation()} className="w-full max-w-xs items-center rounded-3xl border border-white/10 bg-[#0F1523] p-6">
            <View className="w-full flex-row items-center justify-between">
              <Text className="text-base font-semibold text-[#F2F2F5]">{myName}</Text>
              <Pressable onPress={() => setQrOpen(false)} hitSlop={10}>
                <X size={18} color="#8E8E98" />
              </Pressable>
            </View>
            <View className="mt-4 rounded-2xl bg-white p-4">
              <QRCode value={url} size={200} backgroundColor="#FFFFFF" color="#080D16" />
            </View>
            <Text className="mt-4 text-center text-xs text-[#8E8E98]">
              Have a friend point their camera at this to open your profile.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
