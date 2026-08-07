// Explore feed. Sections: For You → This Week → This Weekend → Next Week
// (Later only shows when a source filter is active). Filter pill in the header
// opens a bottom sheet for time/source/neighborhood/venue. Card taps open the
// global event sheet with hint data.

import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Filter, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useEventSheet } from '@/components/events/event-sheet-context';
import CreateEventSheet from '@/components/explore/create-event-sheet';
import EventCard from '@/components/explore/event-card';
import FiltersSheet, { FilterState } from '@/components/explore/filters-sheet';
import { useSession } from '@/lib/auth';
import { dedupByTitleVenue } from '@/lib/dedup-recurring';
import { loadExploreFeed, type ExploreEvent, type ExploreFeed } from '@/lib/explore-feed';
import { FRIENDS_VALUE, MY_EVENTS_VALUE } from '@/lib/sources';
import { groupEventsBySection, type SectionKey } from '@/lib/time-ranges';

const SECTION_LIMIT = 15;

const INITIAL_FILTERS: FilterState = {
  neighborhoods: [],
  venues: [],
  sources: [],
  timeRange: '',
};

export default function ExploreScreen() {
  const { session } = useSession();
  const { refreshKey } = useEventSheet();
  const userId = session?.user.id;

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [feed, setFeed] = useState<ExploreFeed | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const filterSheetRef = useRef<BottomSheetModal>(null);
  const createSheetRef = useRef<BottomSheetModal>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const result = await loadExploreFeed(userId, {
      neighborhoods: filters.neighborhoods,
      venues: filters.venues,
      sources: filters.sources,
      timeRange: filters.timeRange as 'this_week' | 'this_weekend' | 'next_week' | 'custom' | '',
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    });
    setFeed(result);
  }, [userId, filters]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const isMyEvents = filters.sources.includes(MY_EVENTS_VALUE);
  const isFriendsCreated = filters.sources.includes(FRIENDS_VALUE);

  // Collapse recurring event rows (same title + venue) into one primary + a
  // count of other dates. Sync scripts create one row per date for recurring
  // NYC.gov events; without this the feed drowns in a single lap-swim
  // repeating 27 times.
  const { deduped, moreDatesByEventId } = useMemo(() => {
    if (!feed) return { deduped: [] as ExploreEvent[], moreDatesByEventId: {} as Record<string, number> };
    const groups = dedupByTitleVenue(feed.events);
    const primaries = groups.map((g) => g.primary);
    const counts: Record<string, number> = {};
    for (const g of groups) counts[g.primary.id] = g.siblings.length;
    return { deduped: primaries, moreDatesByEventId: counts };
  }, [feed]);

  const sections = useMemo(() => groupEventsBySection(deduped), [deduped]);

  const forYouEvents: ExploreEvent[] = useMemo(() => {
    if (!feed) return [];
    // For You IDs may reference a sibling that got dropped in dedup; surface
    // only ones that are still primaries. Rare edge case, no fallback needed.
    const primaryById = new Map(deduped.map((e) => [e.id, e]));
    return feed.forYouEventIds.map((id) => primaryById.get(id)).filter((e): e is ExploreEvent => Boolean(e));
  }, [feed, deduped]);

  const activeFilterCount =
    filters.neighborhoods.length + filters.venues.length + filters.sources.length + (filters.timeRange ? 1 : 0);

  if (!userId) return null;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <View className="flex-row items-center justify-end gap-2 px-6 pb-2 pt-2">
        <Pressable
          onPress={() => filterSheetRef.current?.present()}
          hitSlop={8}
          className="flex-row items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
          <Filter size={13} color="#8E8E98" />
          <Text className="text-xs font-medium text-[#8E8E98]">
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => createSheetRef.current?.present()}
          hitSlop={8}
          className="flex-row items-center gap-1.5 rounded-full border border-[#3B7DD8]/40 bg-[#3B7DD8]/15 px-3 py-1.5">
          <Plus size={13} color="#3B7DD8" />
          <Text className="text-xs font-medium text-[#3B7DD8]">New</Text>
        </Pressable>
      </View>

      {feed === null ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#8E8E98" />
        </View>
      ) : feed.events.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-center text-sm text-[#52525C]">
            {isMyEvents
              ? "You haven't added any upcoming events yet."
              : isFriendsCreated
                ? 'No events from friends yet.'
                : 'No upcoming events found.'}
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerClassName="px-6 pb-24"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
          {forYouEvents.length > 0 ? (
            <Section
              label="For You"
              subLabel="Picked based on your friends and past events"
              events={forYouEvents}
              userId={userId}
              feed={feed}
              moreDatesByEventId={moreDatesByEventId}
            />
          ) : null}

          {sections
            .filter((s) => isMyEvents || isFriendsCreated || s.key !== 'later')
            .map(({ key, label, events }) => (
              <Section
                key={key}
                label={label}
                events={events.slice(0, SECTION_LIMIT)}
                overflowCount={events.length > SECTION_LIMIT ? events.length - SECTION_LIMIT : 0}
                onSeeAll={() => setFilters((f) => ({ ...f, timeRange: key === 'later' ? '' : key }))}
                userId={userId}
                feed={feed}
                moreDatesByEventId={moreDatesByEventId}
              />
            ))}
        </ScrollView>
      )}

      <FiltersSheet
        ref={filterSheetRef}
        value={filters}
        onChange={setFilters}
      />
      <CreateEventSheet ref={createSheetRef} userId={userId} />
    </SafeAreaView>
  );
}

function Section({
  label,
  subLabel,
  events,
  overflowCount,
  onSeeAll,
  userId,
  feed,
  moreDatesByEventId,
}: {
  label: string;
  subLabel?: string;
  events: ExploreEvent[];
  overflowCount?: number;
  onSeeAll?: () => void;
  userId: string;
  feed: ExploreFeed;
  moreDatesByEventId: Record<string, number>;
}) {
  return (
    <View className="mt-6">
      <View className="mb-4 flex-row items-baseline gap-2">
        <Text className="text-2xl font-bold text-[#F2F2F5]">{label}</Text>
        {subLabel ? (
          <Text className="flex-1 text-xs text-[#52525C]" numberOfLines={1}>
            {subLabel}
          </Text>
        ) : null}
      </View>
      <View className="gap-3">
        {events.map((event) => (
          <EventCard
            key={`${label}-${event.id}`}
            event={event}
            userId={userId}
            userInterest={feed.interestByEventId[event.id] ?? null}
            creator={
              event.creator && event.source === 'user_created' && event.created_by !== userId
                ? { id: event.creator.id, name: event.creator.name, photoUrl: event.creator.profile_photo_url }
                : null
            }
            friendActivity={feed.friendActivityByEventId[event.id] ?? []}
            series={event.series ? { id: event.series.id, name: event.series.name, cadence: event.series.cadence } : null}
            moreDatesCount={moreDatesByEventId[event.id] ?? 0}
          />
        ))}
        {overflowCount && onSeeAll ? (
          <Pressable
            onPress={onSeeAll}
            className="flex-row items-center justify-between rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 active:bg-[#3B7DD8]/5">
            <Text className="text-sm font-semibold text-[#3B7DD8]">See all {label}</Text>
            <Text className="text-xs text-[#52525C]">+{overflowCount} more</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
