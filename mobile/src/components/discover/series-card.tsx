// Compact summary card for a series with multiple upcoming occurrences.
// Same 160px width + 56px cover as DiscoverCard so it slots into the
// horizontal-scrolling grid uniformly. Shows series title + count + date
// range instead of a single event's date/time. No inline RSVP — users
// tap to open the series sheet and pick a specific occurrence.

import { Image } from 'expo-image';
import { Layers } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { classifyEvent, getCategoryMeta } from '@/lib/event-categories';
import type { ExploreEvent, FeedSeries } from '@/lib/explore-feed';

const CARD_WIDTH = 160;
const COVER_HEIGHT = 56;

// "Aug 22 – Oct 31" from the min and max occurrence dates. Same-month
// collapses to "Aug 22 – 31"; single-day (edge case) is just "Aug 22".
function formatDateRange(occurrences: ExploreEvent[]): string {
  if (occurrences.length === 0) return '';
  const sorted = occurrences.map((o) => new Date(o.date)).sort((a, b) => a.getTime() - b.getTime());
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const firstLabel = first.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (first.getTime() === last.getTime()) return firstLabel;
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  const lastLabel = sameMonth
    ? String(last.getDate())
    : last.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${firstLabel} – ${lastLabel}`;
}

type Props = {
  series: FeedSeries;
  occurrences: ExploreEvent[];
};

export default function SeriesCard({ series, occurrences }: Props) {
  const { openEvent } = useEventSheet();
  const meta = getCategoryMeta(
    series.category ?? classifyEvent({ title: series.name, venueName: series.venue_name, source: series.source }),
  );
  const CategoryIcon = meta.icon;

  const firstCover = occurrences.find((o) => o.cover_image_url)?.cover_image_url ?? null;
  const dateRange = formatDateRange(occurrences);
  const countLabel = `${occurrences.length} upcoming`;

  // Open the standard event sheet at the earliest upcoming occurrence. The
  // sheet's own "Also on" chip strip surfaces the other dates in this series,
  // so users get the familiar UI + still see the full recurrence set.
  const primary = occurrences[0];

  return (
    <View
      style={{ width: CARD_WIDTH }}
      className="overflow-hidden rounded-xl border border-white/8 bg-[#0F1523]">
      <Pressable
        onPress={() =>
          openEvent(primary.id, {
            title: series.name,
            date: primary.date,
            venueName: series.venue_name,
            externalUrl: primary.external_url,
            source: series.source,
            admissionType: primary.admission_type,
            myInterest: null,
          })
        }
        className="active:opacity-80">
        <View style={{ width: '100%', height: COVER_HEIGHT, backgroundColor: meta.color }}>
          {firstCover ? (
            <Image
              source={{ uri: firstCover }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View className="flex-1 items-center justify-center">
              <CategoryIcon size={20} color="#fff" strokeWidth={2} />
            </View>
          )}
          <View className="absolute right-1.5 top-1.5 flex-row items-center gap-1 rounded-full bg-black/45 px-1.5 py-0.5">
            <Layers size={9} color="#F2F2F5" />
            <Text className="text-[9px] font-semibold text-[#F2F2F5]">Series</Text>
          </View>
        </View>
        <View className="gap-0.5 px-2.5 pt-2 pb-3">
          <Text className="text-[13px] font-semibold text-[#F2F2F5]" numberOfLines={2}>
            {series.name}
          </Text>
          <Text className="text-[10px] text-[#8E8E98]" numberOfLines={1}>
            {countLabel} · {dateRange}
          </Text>
          <Text className="text-[10px] text-[#52525C]" numberOfLines={1}>
            {series.venue_name || 'NYC'}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}
