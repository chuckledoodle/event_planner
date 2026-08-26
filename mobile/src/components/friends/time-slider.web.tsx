// Web time slider (Expo Web target) — swaps the native @react-native-community
// /slider for a DOM range input. Same Props + week-label logic as the native
// time-slider.tsx, so consumers are platform-agnostic.

import { useMemo } from 'react';
import { Text, View } from 'react-native';

type Props = {
  value: number;
  onChange: (week: number) => void;
  totalWeeks?: number;
};

function weekLabel(weekIndex: number): string {
  // Week 0 starts at today (not Sunday) since a past Sunday would mislead.
  const sundayOfWeek = new Date();
  sundayOfWeek.setDate(sundayOfWeek.getDate() - sundayOfWeek.getDay() + weekIndex * 7);
  sundayOfWeek.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = weekIndex === 0 && today > sundayOfWeek ? today : sundayOfWeek;
  const end = new Date(sundayOfWeek);
  end.setDate(end.getDate() + 6);

  const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return start.getTime() === end.getTime() ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

export default function TimeSlider({ value, onChange, totalWeeks = 9 }: Props) {
  const label = useMemo(() => weekLabel(value), [value]);

  return (
    <View className="flex-row items-center gap-3">
      <Text className="text-[11px] font-medium uppercase tracking-wider text-[#52525C]">Week</Text>
      <input
        type="range"
        min={0}
        max={totalWeeks - 1}
        step={1}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        style={{ flex: 1, height: 32, accentColor: '#3B7DD8', cursor: 'pointer' }}
      />
      <Text className="min-w-[120px] text-right text-xs font-medium text-[#F2F2F5]">{label}</Text>
    </View>
  );
}
