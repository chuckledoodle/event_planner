// One card of the Discover Date deck. Placeholder-only while the mode is
// gated: the three actions render but are disabled, and the parent shows
// the not-live banner. Same visual language as DiscoverCard (category
// color bar, title, when, where).

import { Text, View } from 'react-native';

import { getCategoryMeta, type EventCategory } from '@/lib/event-categories';
import { STATUS_COLORS } from '@/lib/status-colors';

export type DeckTemplate = {
  id: string;
  title: string;
  when: string;
  venue: string;
  category: EventCategory;
};

type Props = { template: DeckTemplate; disabled: boolean };

export default function DateDeckCard({ template, disabled }: Props) {
  const meta = getCategoryMeta(template.category);
  const Icon = meta.icon;
  return (
    <View className="overflow-hidden rounded-2xl border border-white/8 bg-[#0F1523]">
      <View style={{ backgroundColor: meta.color }} className="h-1.5 w-full" />
      <View className="p-4">
        <View className="flex-row items-center gap-1.5">
          <Icon size={12} color={meta.color} />
          <Text className="text-[11px] uppercase tracking-wider text-[#8E8E98]">{meta.label}</Text>
        </View>
        <Text className="mt-1.5 text-base font-semibold text-[#F2F2F5]">{template.title}</Text>
        <Text className="mt-1 text-xs text-[#8E8E98]">{template.when} · {template.venue}</Text>
        <View className="mt-4 flex-row gap-2" style={{ opacity: disabled ? 0.4 : 1 }}>
          <Action label="Pass" color="#52525C" />
          <Action label="Interested" color={STATUS_COLORS.interested} />
          <Action label="Going" color={STATUS_COLORS.going} />
        </View>
      </View>
    </View>
  );
}

function Action({ label, color }: { label: string; color: string }) {
  return (
    <View
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      style={{ borderColor: color }}
      className="flex-1 items-center rounded-xl border px-2 py-2">
      <Text style={{ color }} className="text-xs font-semibold">{label}</Text>
    </View>
  );
}
