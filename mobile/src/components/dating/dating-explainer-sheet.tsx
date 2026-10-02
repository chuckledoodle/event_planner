// "What is Discover Date?" modal, opened from the ⓘ next to the Settings
// toggle. Turning the mode off is the toggle itself (pause, filters kept);
// there is no separate delete (dropped 2026-10-01, Chuck).

import { X } from 'lucide-react-native';
import { Modal, Pressable, Text, View } from 'react-native';

export const DISCOVER_DATE_EXPLAINER =
  'Discover Date shows you events where people you might want to date are going, based on your filters and theirs. ' +
  'You never see who; they never see you. Friends and contacts are never included. Turn it off any time.';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function DatingExplainerSheet({ visible, onClose }: Props) {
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
        </Pressable>
      </Pressable>
    </Modal>
  );
}
