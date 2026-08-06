// Orchestrates the friends map: loads activity feed on mount, filters by the
// selected week, and hosts the map + floating chrome (pin-mode toggle,
// slider, optional create-event FAB).

import { Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CategoryFilterStrip from './category-filter-strip';
import EventPinMap from './event-pin-map';
import PinModeToggle, { PinMode } from './pin-mode-toggle';
import TimeSlider from './time-slider';

import { useEventSheet } from '@/components/events/event-sheet-context';
import type { EventCategory } from '@/lib/event-categories';
import { loadFriendActivityFeed, type FeedResult } from '@/lib/friend-graph';

// Empirical UITabBar content height for expo-router NativeTabs on modern iOS
// — the 49pt "classic" default overshoots. Combined with insets.bottom (home
// indicator) this pins the slider flush against the top edge of the tab bar.
const TAB_BAR_HEIGHT = 32;

const TOTAL_WEEKS = 9;

function getWeekBounds(weekIndex: number): { start: Date; end: Date } {
  const now = new Date();
  const startOfThisWeek = new Date(now);
  startOfThisWeek.setDate(now.getDate() - now.getDay());
  startOfThisWeek.setHours(0, 0, 0, 0);
  const start = new Date(startOfThisWeek);
  start.setDate(startOfThisWeek.getDate() + weekIndex * 7);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start, end };
}

type Props = {
  myUserId: string;
  onCreateEvent?: () => void;
  onMapLongPress?: (coord: { latitude: number; longitude: number }) => void;
};

export default function FriendsActivityView({ myUserId, onCreateEvent, onMapLongPress }: Props) {
  const insets = useSafeAreaInsets();
  const topChromeOffset = insets.top + 8;
  // Slider hugs the tab bar (no gap); FAB anchors 60pt above that.
  const bottomChromeOffset = insets.bottom + TAB_BAR_HEIGHT;
  const { refreshKey } = useEventSheet();

  const [feed, setFeed] = useState<FeedResult | null>(null);
  const [selectedWeek, setSelectedWeek] = useState(0);
  const [pinMode, setPinMode] = useState<PinMode>('category');
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | null>(null);

  const load = useCallback(async () => {
    const result = await loadFriendActivityFeed(myUserId);
    setFeed(result);
  }, [myUserId]);

  // Refetch when the event sheet reports a change (RSVP toggled inside).
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const { start, end } = useMemo(() => getWeekBounds(selectedWeek), [selectedWeek]);

  const weekEvents = useMemo(
    () => (feed?.activityEvents ?? []).filter((e) => {
      const d = new Date(e.date);
      return d >= start && d < end;
    }),
    [feed, start, end]
  );

  const weekMyOwn = useMemo(
    () => (feed?.myOwnEvents ?? []).filter((e) => {
      const d = new Date(e.date);
      return d >= start && d < end;
    }),
    [feed, start, end]
  );

  if (!feed) {
    return (
      <View className="flex-1 items-center justify-center bg-[#080D16]">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  if (feed.friendCount === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-[#080D16] px-8">
        <Text className="text-2xl">👥</Text>
        <Text className="text-center text-sm font-medium text-[#F2F2F5]">
          Add friends to see where your crew is going
        </Text>
        <Text className="text-center text-xs text-[#52525C]">
          Head to the Profile tab to add friends by email or share an invite link.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-[#080D16]">
      <EventPinMap
        events={weekEvents}
        myOwnEvents={weekMyOwn}
        mode={pinMode}
        userInterestsByEventId={feed.userInterestsByEventId}
        categoryFilter={categoryFilter}
        onLongPress={onMapLongPress}
      />

      <View
        style={{ position: 'absolute', left: 12, right: 12, top: topChromeOffset }}
        className="flex-row items-center justify-end">
        <PinModeToggle value={pinMode} onChange={setPinMode} />
      </View>

      {/* Category quick filter — sits below the pin-mode toggle. Horizontal
          scroll so all 15 categories are reachable without a modal. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: topChromeOffset + 40 }}>
        <CategoryFilterStrip value={categoryFilter} onChange={setCategoryFilter} />
      </View>

      <View
        style={{ position: 'absolute', left: 12, right: 12, bottom: bottomChromeOffset }}
        className="rounded-xl border border-white/10 bg-[#0F1523]/90 px-3 py-2">
        <TimeSlider value={selectedWeek} onChange={setSelectedWeek} totalWeeks={TOTAL_WEEKS} />
      </View>

      {onCreateEvent ? (
        <Pressable
          onPress={onCreateEvent}
          hitSlop={8}
          style={{
            position: 'absolute',
            right: 16,
            bottom: bottomChromeOffset + 60,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: '#3B7DD8',
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.35,
            shadowRadius: 6,
            elevation: 6,
          }}>
          <Plus size={26} color="#fff" strokeWidth={2.5} />
        </Pressable>
      ) : null}
    </View>
  );
}
