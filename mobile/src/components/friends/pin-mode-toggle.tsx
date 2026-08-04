import { Pressable, Text, View } from 'react-native';

export type PinMode = 'category' | 'friend';

type Props = {
  value: PinMode;
  onChange: (mode: PinMode) => void;
};

export default function PinModeToggle({ value, onChange }: Props) {
  return (
    <View className="flex-row rounded-full border border-white/10 bg-[#0F1523]/85 p-0.5">
      {(['category', 'friend'] as const).map((m) => {
        const selected = value === m;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            className={`rounded-full px-2.5 py-1 ${selected ? 'bg-white/10' : ''}`}>
            <Text
              className={`text-[10px] font-semibold uppercase tracking-wider ${selected ? 'text-[#F2F2F5]' : 'text-[#52525C]'}`}>
              {m === 'category' ? 'Type' : 'Friends'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
