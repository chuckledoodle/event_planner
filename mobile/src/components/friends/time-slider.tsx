import Slider from '@react-native-community/slider';
import { useMemo } from 'react';
import { Text, View } from 'react-native';

type Props = {
  value: number;
  onChange: (week: number) => void;
  totalWeeks?: number;
};

function weekLabel(weekIndex: number): string {
  const start = new Date();
  start.setDate(start.getDate() - start.getDay() + weekIndex * 7);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${fmt(start)} – ${fmt(end)}`;
}

export default function TimeSlider({ value, onChange, totalWeeks = 9 }: Props) {
  const label = useMemo(() => weekLabel(value), [value]);

  return (
    <View className="flex-row items-center gap-3">
      <Text className="text-[11px] font-medium uppercase tracking-wider text-[#52525C]">Week</Text>
      <Slider
        style={{ flex: 1, height: 32 }}
        minimumValue={0}
        maximumValue={totalWeeks - 1}
        step={1}
        value={value}
        onValueChange={(v) => onChange(Math.round(v))}
        minimumTrackTintColor="#3B7DD8"
        maximumTrackTintColor="#52525C"
        thumbTintColor="#3B7DD8"
      />
      <Text className="min-w-[120px] text-right text-xs font-medium text-[#F2F2F5]">{label}</Text>
    </View>
  );
}
