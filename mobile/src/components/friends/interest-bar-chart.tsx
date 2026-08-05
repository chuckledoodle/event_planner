// Horizontal bar chart. Ports web components/interest-bar-chart.tsx to RN.
// Bars scale to the max count in the group so relative sizes read at a glance.

import { Text, View } from 'react-native';

export type BarGroup = { name: string; count: number };

function BarRow({ name, count, max }: { name: string; count: number; max: number }) {
  const pct = Math.round((count / max) * 100);
  return (
    <View className="flex-row items-center gap-3">
      <Text numberOfLines={1} className="w-32 shrink-0 text-sm text-[#F2F2F5]">
        {name}
      </Text>
      <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
        <View
          style={{ width: `${pct}%`, height: '100%', backgroundColor: '#3B7DD8', opacity: 0.7, borderRadius: 999 }}
        />
      </View>
      <Text className="w-6 shrink-0 text-right text-xs text-[#52525C]">{count}</Text>
    </View>
  );
}

export default function InterestBarChart({
  title,
  groups,
  emptyText = 'Nothing yet.',
}: {
  title: string;
  groups: BarGroup[];
  emptyText?: string;
}) {
  const max = groups[0]?.count ?? 1;
  return (
    <View className="gap-3">
      <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">{title}</Text>
      {groups.length === 0 ? (
        <Text className="text-sm text-[#52525C]">{emptyText}</Text>
      ) : (
        <View className="gap-3">
          {groups.map((g) => (
            <BarRow key={g.name} name={g.name} count={g.count} max={max} />
          ))}
        </View>
      )}
    </View>
  );
}
