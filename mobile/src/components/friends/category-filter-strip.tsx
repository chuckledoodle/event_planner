// Horizontal chip strip for filtering the Friends map by event category.
// Chips use the category palette from lib/event-categories.ts so they visually
// match the pin colors. Selected chip is filled; unselected is outlined.
// 'All' resets to no filter.

import { Pressable, ScrollView, Text, View } from 'react-native';

import { CATEGORIES, type EventCategory } from '@/lib/event-categories';

type Props = {
  value: EventCategory | null;
  onChange: (value: EventCategory | null) => void;
};

export default function CategoryFilterStrip({ value, onChange }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 12, gap: 6, paddingVertical: 6 }}>
      {/* "All" chip — neutral color, always leftmost */}
      <Chip
        label="All"
        color="#52525C"
        selected={value === null}
        onPress={() => onChange(null)}
      />
      {CATEGORIES.map((c) => (
        <Chip
          key={c.value}
          label={c.label}
          color={c.color}
          selected={value === c.value}
          onPress={() => onChange(value === c.value ? null : c.value)}
        />
      ))}
    </ScrollView>
  );
}

function Chip({
  label,
  color,
  selected,
  onPress,
}: {
  label: string;
  color: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={{
        backgroundColor: selected ? color : '#0F1523E6',
        borderColor: selected ? color : color + '66',
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}>
      <View className="flex-row items-center gap-1.5">
        {!selected ? (
          <View
            style={{ backgroundColor: color, width: 6, height: 6, borderRadius: 3 }}
          />
        ) : null}
        <Text
          style={{
            color: selected ? '#fff' : color,
            fontSize: 11,
            fontWeight: '700',
          }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
