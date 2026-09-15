// One-line dismissible hint. Pair with useOneTimeHint; the parent decides
// placement (inline under a control, or floated over a map).

import { X } from 'lucide-react-native';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  text: string;
  onDismiss: () => void;
  style?: StyleProp<ViewStyle>;
};

export default function OneTimeHint({ text, onDismiss, style }: Props) {
  return (
    <View
      style={style}
      className="flex-row items-start gap-2 rounded-xl border border-white/10 bg-[#0F1523]/95 py-2 pl-3 pr-2">
      <Text className="flex-1 text-xs leading-relaxed text-[#8E8E98]">{text}</Text>
      <Pressable
        onPress={onDismiss}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Dismiss hint"
        className="h-5 w-5 items-center justify-center rounded-full bg-white/10 active:bg-white/20">
        <X size={12} color="#F2F2F5" />
      </Pressable>
    </View>
  );
}
