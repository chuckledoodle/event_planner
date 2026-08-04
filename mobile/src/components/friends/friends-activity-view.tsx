// Orchestrates the friends map: loads activity feed on mount, filters by the
// selected week, and hosts the map + slider + pin-mode toggle.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import EventPinMap from './event-pin-map';
import PinModeToggle, { PinMode } from './pin-mode-toggle';
import TimeSlider from './time-slider';

import { loadFriendActivityFeed, type FeedResult } from '@/lib/friend-graph';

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
  onManageFriends: () => void;
};

export default function FriendsActivityView({ myUserId, onManageFriends }: Props) {
  const [feed, setFeed] = useState<FeedResult | null>(null);
  const [selectedWeek, setSelectedWeek] = useState(0);
  const [pinMode, setPinMode] = useState<PinMode>('category');

  const load = useCallback(async () => {
    const result = await loadFriendActivityFeed(myUserId);
    setFeed(result);
  }, [myUserId]);

  useEffect(() => {
    load();
  }, [load]);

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

  const { uniqueEventCount, unmappedEventCount } = useMemo(() => {
    const all = new Set(weekEvents.map((e) => e.eventId));
    for (const m of weekMyOwn) all.add(m.eventId);
    const withCoords = new Set(
      weekEvents.filter((e) => e.latitude != null && e.longitude != null).map((e) => e.eventId)
    );
    return { uniqueEventCount: all.size, unmappedEventCount: all.size - withCoords.size - weekMyOwn.length };
  }, [weekEvents, weekMyOwn]);

  if (!feed) {
    return (
      <View className="flex-1 items-center justify-center bg-[#080D16]">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  if (feed.friendCount === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-[#080D16] px-8">
        <Text className="text-2xl">👥</Text>
        <Text className="text-center text-sm font-medium text-[#F2F2F5]">
          Add friends to see where your crew is going
        </Text>
        <Text className="text-center text-xs text-[#52525C]">
          Their event activity will appear here on the map.
        </Text>
        <Text
          onPress={onManageFriends}
          className="mt-2 overflow-hidden rounded-xl bg-[#3B7DD8] px-5 py-2.5 text-sm font-semibold text-white">
          Add friends
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-[#080D16]">
      <View className="flex-1">
        <EventPinMap
          events={weekEvents}
          myOwnEvents={weekMyOwn}
          mode={pinMode}
          myUserId={myUserId}
          userInterestsByEventId={feed.userInterestsByEventId}
          onInterestChange={load}
        />

        <View className="absolute right-3 top-3">
          <PinModeToggle value={pinMode} onChange={setPinMode} />
        </View>

        <View className="absolute inset-x-3 bottom-16 rounded-xl border border-white/10 bg-[#0F1523]/90 px-3 py-2">
          <TimeSlider value={selectedWeek} onChange={setSelectedWeek} totalWeeks={TOTAL_WEEKS} />
        </View>

        <View className="absolute inset-x-3 bottom-3 flex-row items-center justify-between rounded-lg bg-[#0F1523]/80 px-3 py-1.5">
          <Text className="text-[11px] text-[#52525C]">
            {uniqueEventCount === 0
              ? 'No activity this week — slide to another week.'
              : `${uniqueEventCount} event${uniqueEventCount === 1 ? '' : 's'} this week`}
          </Text>
          {unmappedEventCount > 0 ? (
            <Text className="text-[11px] italic text-[#52525C]">
              {unmappedEventCount} not shown (no location)
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}
