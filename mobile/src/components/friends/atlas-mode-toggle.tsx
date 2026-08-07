import { Pressable, Text, View } from 'react-native';

export type AtlasMode = 'friends' | 'explore';

type Props = {
  value: AtlasMode;
  onChange: (mode: AtlasMode) => void;
};

export default function AtlasModeToggle({ value, onChange }: Props) {
  return (
    <View className="flex-row rounded-full border border-white/10 bg-[#0F1523]/85 p-0.5">
      {(['friends', 'explore'] as const).map((m) => {
        const selected = value === m;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            className={`rounded-full px-2.5 py-1 ${selected ? 'bg-white/10' : ''}`}>
            <Text
              className={`text-[10px] font-semibold uppercase tracking-wider ${selected ? 'text-[#F2F2F5]' : 'text-[#52525C]'}`}>
              {m === 'friends' ? 'Friends' : 'Explore'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
