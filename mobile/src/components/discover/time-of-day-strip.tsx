// Horizontal chip strip for the Discover time-of-day filter. Multi-select
// (2026-09-16, Chuck: Morning + Afternoon is "daytime"); an empty set is
// "Any", like the category chips. Independent of the date chips above it so
// Weekend + Evening or Custom + Morning compose. Styling mirrors the
// time-range chips.

import { Pressable, ScrollView, Text } from 'react-native';

import { TIME_OF_DAY_OPTIONS, type TimeOfDayKey } from '@/lib/time-of-day';

type Props = {
  value: Set<TimeOfDayKey>;
  onChange: (value: Set<TimeOfDayKey>) => void;
};

// Explicit heights: a horizontal ScrollView in a flex column must not
// depend on measuring its content (see the time-range strip).
const CHIP_HEIGHT = 32;
const STRIP_HEIGHT = CHIP_HEIGHT + 16;

export default function TimeOfDayStrip({ value, onChange }: Props) {
  const toggle = (key: TimeOfDayKey) => {
    const next = new Set(value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0, height: STRIP_HEIGHT }}
      contentContainerStyle={{ paddingHorizontal: 12, gap: 8, paddingVertical: 8 }}>
      <Chip label="Any" selected={value.size === 0} onPress={() => onChange(new Set())} />
      {TIME_OF_DAY_OPTIONS.map((o) => (
        <Chip key={o.value} label={o.label} selected={value.has(o.value)} onPress={() => toggle(o.value)} />
      ))}
    </ScrollView>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ height: CHIP_HEIGHT }}
      className={`justify-center rounded-full border px-4 ${
        selected ? 'border-[#3B7DD8] bg-[#3B7DD8]' : 'border-white/10 bg-white/5'
      }`}>
      <Text className={`text-[13px] font-semibold ${selected ? 'text-white' : 'text-[#8E8E98]'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
