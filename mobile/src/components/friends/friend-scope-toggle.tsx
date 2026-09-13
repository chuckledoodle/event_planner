import { Pressable, Text, View } from 'react-native';

// Which events the map shows, by social distance:
//   'friends' — only events at least one direct friend is interested/going to
//   'network' — also include events only a friend-of-friend is attending
export type FriendScope = 'friends' | 'network';

type Props = {
  value: FriendScope;
  onChange: (scope: FriendScope) => void;
};

const LABELS: Record<FriendScope, string> = {
  friends: 'Friends',
  network: 'Friends of Friends',
};

export default function FriendScopeToggle({ value, onChange }: Props) {
  return (
    <View className="flex-row rounded-full border border-white/10 bg-[#0F1523]/85 p-0.5">
      {(['friends', 'network'] as const).map((s) => {
        const selected = value === s;
        return (
          <Pressable
            key={s}
            onPress={() => onChange(s)}
            className={`rounded-full px-2.5 py-1 ${selected ? 'bg-white/10' : ''}`}>
            <Text
              className={`text-[10px] font-semibold uppercase tracking-wider ${selected ? 'text-[#F2F2F5]' : 'text-[#52525C]'}`}>
              {LABELS[s]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
