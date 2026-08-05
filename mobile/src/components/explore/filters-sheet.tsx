// Filter bottom sheet for Explore. Same dimensions as web filters-drawer:
// time range, source, neighborhood (multi), venue (multi). State is owned by
// the Explore screen; this component just displays + emits the delta.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useEffect, useState, type Ref } from 'react';
import { Pressable, Text, View } from 'react-native';

import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods';
import { EVENT_SOURCES, FRIENDS_VALUE, MY_EVENTS_VALUE } from '@/lib/sources';
import { TIME_RANGE_OPTIONS } from '@/lib/time-ranges';
import { POPULAR_VENUES } from '@/lib/venues';

export type FilterState = {
  neighborhoods: string[];
  venues: string[];
  sources: string[];
  timeRange: string;
};

const SOURCE_OPTIONS = [
  { value: MY_EVENTS_VALUE, label: 'My events' },
  { value: FRIENDS_VALUE, label: "Friends' events" },
  ...EVENT_SOURCES.map((s) => ({ value: s.value, label: s.label })),
];

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`mb-2 mr-2 rounded-full border px-3 py-1.5 ${
        selected ? 'border-[#3B7DD8] bg-[#3B7DD8]/15' : 'border-white/10 bg-white/5'
      }`}>
      <Text className={`text-xs font-medium ${selected ? 'text-[#3B7DD8]' : 'text-[#8E8E98]'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

type Props = {
  value: FilterState;
  onChange: (next: FilterState) => void;
  ref?: Ref<BottomSheetModal>;
};

export default function FiltersSheet({ value, onChange, ref }: Props) {
  const [draft, setDraft] = useState<FilterState>(value);

  // Keep draft in sync with parent's committed value. Previously the initial
  // useState value froze at first render, so reopening the sheet showed stale
  // chip selection — and Apply would then clobber the real filters.
  useEffect(() => {
    setDraft(value);
  }, [value]);

  function reset() {
    setDraft({ neighborhoods: [], venues: [], sources: [], timeRange: '' });
  }

  function toggleMulti(field: 'neighborhoods' | 'venues', item: string) {
    setDraft((d) => ({
      ...d,
      [field]: d[field].includes(item) ? d[field].filter((v) => v !== item) : [...d[field], item],
    }));
  }

  function selectSource(source: string) {
    setDraft((d) => ({
      ...d,
      // Sources on web are single-select via URL param convention.
      sources: d.sources.includes(source) ? [] : [source],
    }));
  }

  function selectTimeRange(range: string) {
    setDraft((d) => ({
      ...d,
      timeRange: d.timeRange === range ? '' : range,
    }));
  }

  const activeCount =
    draft.neighborhoods.length + draft.venues.length + draft.sources.length + (draft.timeRange ? 1 : 0);

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={['85%']}
      backgroundStyle={{ backgroundColor: '#0F1523' }}
      handleIndicatorStyle={{ backgroundColor: '#52525C' }}
      enablePanDownToClose
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
      )}>
      <View className="flex-row items-center justify-between border-b border-white/10 px-5 pb-3">
        <Text className="text-base font-semibold text-[#F2F2F5]">Filters</Text>
        <View className="flex-row gap-2">
          {activeCount > 0 ? (
            <Pressable onPress={reset} className="rounded-full border border-white/10 px-3 py-1.5">
              <Text className="text-xs text-[#8E8E98]">Clear</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 100 }}>
        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">When</Text>
          <View className="flex-row flex-wrap">
            {TIME_RANGE_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={draft.timeRange === opt.value}
                onPress={() => selectTimeRange(opt.value)}
              />
            ))}
          </View>
        </View>

        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">Source</Text>
          <View className="flex-row flex-wrap">
            {SOURCE_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={draft.sources.includes(opt.value)}
                onPress={() => selectSource(opt.value)}
              />
            ))}
          </View>
        </View>

        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">Neighborhood</Text>
          <View className="flex-row flex-wrap">
            {APPROVED_NEIGHBORHOODS.map((n) => (
              <Chip
                key={n}
                label={n}
                selected={draft.neighborhoods.includes(n)}
                onPress={() => toggleMulti('neighborhoods', n)}
              />
            ))}
          </View>
        </View>

        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">Venue</Text>
          <View className="flex-row flex-wrap">
            {POPULAR_VENUES.map((v) => (
              <Chip
                key={v}
                label={v}
                selected={draft.venues.includes(v)}
                onPress={() => toggleMulti('venues', v)}
              />
            ))}
          </View>
        </View>
      </BottomSheetScrollView>

      <View
        style={{ position: 'absolute', left: 0, right: 0, bottom: 24, paddingHorizontal: 20 }}>
        <Pressable
          onPress={() => {
            onChange(draft);
            (ref as { current?: BottomSheetModal | null } | null)?.current?.dismiss();
          }}
          className="flex-row items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
          <Text className="text-base font-semibold text-white">
            Go {activeCount > 0 ? `(${activeCount})` : ''}
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}
