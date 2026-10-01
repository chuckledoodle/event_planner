// "What is Discover Date?" modal, opened from the ⓘ next to the Settings
// toggle. Also hosts "Remove dating profile" (full delete; pausing is the
// toggle itself) so the Settings row stays a single line.

import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';

import { deleteDatingProfile } from '@/lib/dating-profile';

export const DISCOVER_DATE_EXPLAINER =
  'Discover Date shows you events where people you might want to date are going, based on your filters and theirs. ' +
  'You never see who; they never see you. Friends and contacts are never included. Turn it off any time.';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  hasProfile: boolean;
};

export default function DatingExplainerSheet({ visible, onClose, userId, hasProfile }: Props) {
  const [error, setError] = useState<string | null>(null);

  function confirmRemove() {
    Alert.alert(
      'Remove dating profile?',
      'Your filters are deleted and the Date tab goes away. You can opt in again later.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteDatingProfile(userId);
            if (!res.ok) return setError(res.msg);
            setError(null);
            onClose();
          },
        },
      ],
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 items-center justify-center bg-black/70 px-8">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0F1523] p-6">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-semibold text-[#F2F2F5]">Discover Date</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color="#8E8E98" />
            </Pressable>
          </View>
          <Text className="mt-3 text-sm leading-relaxed text-[#C7C7CF]">{DISCOVER_DATE_EXPLAINER}</Text>
          {hasProfile ? (
            <Pressable onPress={confirmRemove} hitSlop={6} className="mt-5 self-start active:opacity-70">
              <Text className="text-xs text-red-400">Remove dating profile</Text>
            </Pressable>
          ) : null}
          {error ? <Text className="mt-2 text-xs text-red-400">{error}</Text> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
