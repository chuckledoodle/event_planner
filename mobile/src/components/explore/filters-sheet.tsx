// Filter bottom sheet for Explore. Same dimensions as web filters-drawer:
// time range (including custom date range), source, neighborhood (multi),
// venue (multi). State is owned by the Explore screen; this component just
// displays + emits the delta.
//
// Custom date range uses plain YYYY-MM-DD text inputs — no native date
// picker (would need EAS rebuild for @react-native-community/datetimepicker).
// Not the fanciest but fine for MVP; can swap to a native picker later.

import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  TouchableOpacity,
} from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useState, type Ref } from 'react';
import { Text, TextInput, View } from 'react-native';

import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods';
import { EVENT_SOURCES, FRIENDS_VALUE, MY_EVENTS_VALUE } from '@/lib/sources';
import { TIME_RANGE_OPTIONS } from '@/lib/time-ranges';
import { POPULAR_VENUES } from '@/lib/venues';

export type FilterState = {
  neighborhoods: string[];
  venues: string[];
  sources: string[];
  timeRange: string;
  dateFrom?: string;
  dateTo?: string;
};

const SOURCE_OPTIONS = [
  { value: MY_EVENTS_VALUE, label: 'My events' },
  { value: FRIENDS_VALUE, label: "Friends' events" },
  ...EVENT_SOURCES.map((s) => ({ value: s.value, label: s.label })),
];

const TIME_OPTIONS_WITH_CUSTOM = [
  ...TIME_RANGE_OPTIONS,
  { value: 'custom', label: 'Custom range' },
];

// Very loose YYYY-MM-DD validator — checks shape, not calendar validity.
function isValidDate(s: string | undefined): boolean {
  if (!s) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00');
  return !isNaN(d.getTime());
}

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
    <TouchableOpacity
      onPress={onPress}
      className={`mb-2 mr-2 rounded-full border px-3 py-1.5 ${
        selected ? 'border-[#3B7DD8] bg-[#3B7DD8]/15' : 'border-white/10 bg-white/5'
      }`}>
      <Text className={`text-xs font-medium ${selected ? 'text-[#3B7DD8]' : 'text-[#8E8E98]'}`}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

type Props = {
  value: FilterState;
  onChange: (next: FilterState) => void;
  ref?: Ref<BottomSheetModal>;
};

export default function FiltersSheet({ value, onChange, ref }: Props) {
  const [draft, setDraft] = useState<FilterState>(value);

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
      sources: d.sources.includes(source) ? [] : [source],
    }));
  }

  function selectTimeRange(range: string) {
    setDraft((d) => {
      const nextRange = d.timeRange === range ? '' : range;
      // Clear date fields whenever the time-range chip changes to something
      // other than 'custom' — otherwise a stale from/to could apply.
      if (nextRange !== 'custom') {
        return { ...d, timeRange: nextRange, dateFrom: undefined, dateTo: undefined };
      }
      return { ...d, timeRange: nextRange };
    });
  }

  const customValid =
    draft.timeRange !== 'custom' ||
    (isValidDate(draft.dateFrom) &&
      isValidDate(draft.dateTo) &&
      (draft.dateFrom as string) <= (draft.dateTo as string));

  const activeCount =
    draft.neighborhoods.length + draft.venues.length + draft.sources.length + (draft.timeRange ? 1 : 0);

  const renderFooter = useCallback(
    (footerProps: React.ComponentProps<typeof BottomSheetFooter>) => (
      <BottomSheetFooter {...footerProps} bottomInset={24}>
        <View className="px-5">
          <TouchableOpacity
            onPress={() => {
              if (!customValid) return;
              onChange(draft);
              (ref as { current?: BottomSheetModal | null } | null)?.current?.dismiss();
            }}
            disabled={!customValid}
            className={`flex-row items-center justify-center rounded-xl px-4 py-3 ${
              customValid ? 'bg-[#3B7DD8]' : 'bg-[#3B7DD8]/40'
            }`}>
            <Text className="text-base font-semibold text-white">
              Go{activeCount > 0 ? ` (${activeCount})` : ''}
            </Text>
          </TouchableOpacity>
        </View>
      </BottomSheetFooter>
    ),
    [activeCount, customValid, draft, onChange, ref]
  );

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={['85%']}
      backgroundStyle={{ backgroundColor: '#0F1523' }}
      handleIndicatorStyle={{ backgroundColor: '#52525C' }}
      enablePanDownToClose
      footerComponent={renderFooter}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
      )}>
      <View className="flex-row items-center justify-between border-b border-white/10 px-5 pb-3">
        <Text className="text-base font-semibold text-[#F2F2F5]">Filters</Text>
        <View className="flex-row gap-2">
          {activeCount > 0 ? (
            <TouchableOpacity onPress={reset} className="rounded-full border border-white/10 px-3 py-1.5">
              <Text className="text-xs text-[#8E8E98]">Clear</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 120 }}>
        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525C]">When</Text>
          <View className="flex-row flex-wrap">
            {TIME_OPTIONS_WITH_CUSTOM.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={draft.timeRange === opt.value}
                onPress={() => selectTimeRange(opt.value)}
              />
            ))}
          </View>

          {draft.timeRange === 'custom' ? (
            <View className="mt-3 gap-2">
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Text className="mb-1 text-[10px] uppercase tracking-wider text-[#52525C]">From</Text>
                  <TextInput
                    value={draft.dateFrom ?? ''}
                    onChangeText={(v) => setDraft((d) => ({ ...d, dateFrom: v }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#52525C"
                    autoCapitalize="none"
                    autoCorrect={false}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-[#F2F2F5]"
                  />
                </View>
                <View className="flex-1">
                  <Text className="mb-1 text-[10px] uppercase tracking-wider text-[#52525C]">To</Text>
                  <TextInput
                    value={draft.dateTo ?? ''}
                    onChangeText={(v) => setDraft((d) => ({ ...d, dateTo: v }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#52525C"
                    autoCapitalize="none"
                    autoCorrect={false}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-[#F2F2F5]"
                  />
                </View>
              </View>
              {!customValid ? (
                <Text className="text-[11px] text-red-400">
                  Enter valid YYYY-MM-DD dates (From must be ≤ To).
                </Text>
              ) : null}
            </View>
          ) : null}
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
    </BottomSheetModal>
  );
}
