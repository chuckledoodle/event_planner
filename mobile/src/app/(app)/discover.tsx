// Discover — grid of events the user's friends/FOFs aren't already
// attending (those show on Atlas). Two views: list (default, 3-row deep
// grid with horizontal scroll) and map (category-pinned events).
//
// Inline chrome (top to bottom):
//   - Search bar + view toggle
//   - Time range chips (includes Custom → inline date pickers)
//   - Time-of-day chips (Morning/Afternoon/Evening; composes with the above)
//   - Category chips
// No "More filters" — neighborhood/venue filters are deferred until we
// need them again.

import { List, Map as MapIcon, Plus, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AtlasBackground from '@/components/atlas-background';
import DiscoverCard from '@/components/discover/discover-card';
import SeriesCard from '@/components/discover/series-card';
import { useEventSheet } from '@/components/events/event-sheet-context';
import CategoryFilterStrip from '@/components/friends/category-filter-strip';
import { useRefreshOnReturn } from '@/hooks/use-refresh-on-return';
import EventPinMap from '@/components/friends/event-pin-map';
import TimeOfDayStrip from '@/components/discover/time-of-day-strip';
import DateTimeField from '@/components/ui/date-time-field';
import { useSession } from '@/lib/auth';
import type { EventCategory } from '@/lib/event-categories';
import { loadExploreFeed, loadFeedCache, type ExploreEvent, type ExploreFeed, type FeedCache, type FeedItem } from '@/lib/explore-feed';
import type { TimeOfDayKey } from '@/lib/time-of-day';

type ViewMode = 'list' | 'map';
type TimeChip = 'any' | 'this_week' | 'this_weekend' | 'custom';

const TIME_CHIPS: { key: TimeChip; label: string }[] = [
  { key: 'any', label: 'Anytime' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_weekend', label: 'Weekend' },
  { key: 'custom', label: 'Custom' },
];

const GRID_ROWS = 3;
// Custom date pickers: today through one year out.
const MAX_RANGE_DAYS = 365;
// Explicit heights so the horizontal chip strip never depends on measuring
// its own content — that measurement lagged when the custom date row
// appeared below it and clipped the chips' bottom edge.
const TIME_CHIP_HEIGHT = 32;
const TIME_CHIP_STRIP_HEIGHT = TIME_CHIP_HEIGHT + 16;
const SEARCH_DEBOUNCE_MS = 250;
const INITIAL_VISIBLE = 24;
const PAGE_SIZE = 24;

function toLoaderTimeRange(chip: TimeChip): 'this_week' | 'this_weekend' | 'custom' | '' {
  if (chip === 'this_week' || chip === 'this_weekend') return chip;
  if (chip === 'custom') return 'custom';
  return '';
}

export default function DiscoverScreen() {
  const { session } = useSession();
  const { refreshKey, bumpRefresh } = useEventSheet();
  const userId = session?.user.id;

  const [categories, setCategories] = useState<Set<EventCategory>>(() => new Set());
  const [timeChip, setTimeChip] = useState<TimeChip>('any');
  const [customFrom, setCustomFrom] = useState<string | undefined>(undefined);
  const [customTo, setCustomTo] = useState<string | undefined>(undefined);
  const [timeOfDay, setTimeOfDay] = useState<Set<TimeOfDayKey>>(() => new Set());
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [searchInput, setSearchInput] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [feed, setFeed] = useState<ExploreFeed | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Session cache of network exclusion + past-interest signals. Doesn't
  // change on filter tweaks, so we fetch it once (and on refreshKey bumps)
  // rather than paying the cost inside every loadExploreFeed call.
  const [cache, setCache] = useState<FeedCache | null>(null);
  // Client-side pagination: how many events to render. Reset whenever
  // filters change so "Show more" always starts fresh for the new query.
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Reset pagination whenever the effective filter changes. During render,
  // so the new query never paints at the old page depth first.
  const filters = { timeChip, customFrom, customTo, timeOfDay, categories, searchDebounced };
  const [seenFilters, setSeenFilters] = useState(filters);
  if (
    seenFilters.timeChip !== timeChip ||
    seenFilters.customFrom !== customFrom ||
    seenFilters.customTo !== customTo ||
    seenFilters.timeOfDay !== timeOfDay ||
    seenFilters.categories !== categories ||
    seenFilters.searchDebounced !== searchDebounced
  ) {
    setSeenFilters(filters);
    setVisibleCount(INITIAL_VISIBLE);
  }

  // An RSVP on a card patches the feed in place (below) and still bumps the
  // global refreshKey so the map + My Plans pick it up. Reloading Discover
  // for our own bump would recompute `recommended`, drop the card the user
  // just tapped, and reflow the grid a second later. Remember the key value
  // our bump produces and let that one pass through untouched.
  const skipKeyRef = useRef<number | null>(null);
  const handledKeyRef = useRef(refreshKey);
  const handleInterestChange = useCallback(
    (eventId: string, status: 'going' | 'interested' | null) => {
      setFeed((prev) => {
        if (!prev) return prev;
        const interestByEventId = { ...prev.interestByEventId };
        if (status) interestByEventId[eventId] = status;
        else delete interestByEventId[eventId];
        return { ...prev, interestByEventId };
      });
      // The session cache feeds the next filter change; keep it in step so
      // the card just tapped doesn't come back on the next chip.
      setCache((prev) => {
        if (!prev) return prev;
        const myInterests = { ...prev.myInterests };
        if (status) myInterests[eventId] = status;
        else delete myInterests[eventId];
        return { ...prev, myInterests };
      });
      skipKeyRef.current = refreshKey + 1;
      bumpRefresh();
    },
    [refreshKey, bumpRefresh],
  );

  useEffect(() => {
    if (!userId) return;
    if (refreshKey === skipKeyRef.current) return;
    loadFeedCache(userId).then(setCache);
  }, [userId, refreshKey]);

  // Fresh-on-return: reload the feed (and the friend-graph cache behind it)
  // when the tab or the app comes back after STALE_AFTER_MS. See the hook.
  const markLoaded = useRefreshOnReturn(() => {
    if (!userId) return;
    loadFeedCache(userId).then(setCache);
  });

  const load = useCallback(async () => {
    if (!userId) return;
    // Custom range only applies once BOTH dates are set; otherwise the
    // loader falls back to no time constraint (Anytime).
    const timeRange = toLoaderTimeRange(timeChip);
    const useCustom = timeChip === 'custom' && customFrom && customTo;
    const result = await loadExploreFeed(
      userId,
      {
        neighborhoods: [],
        venues: [],
        sources: [],
        timeRange: useCustom ? 'custom' : timeRange === 'custom' ? '' : timeRange,
        dateFrom: useCustom ? customFrom : undefined,
        dateTo: useCustom ? customTo : undefined,
        timeOfDay,
        categories,
        search: searchDebounced || undefined,
      },
      cache ?? undefined,
    );
    setFeed(result);
    markLoaded();
  }, [userId, categories, timeChip, customFrom, customTo, timeOfDay, searchDebounced, cache, markLoaded]);

  useEffect(() => {
    const keyChanged = refreshKey !== handledKeyRef.current;
    handledKeyRef.current = refreshKey;
    if (keyChanged && refreshKey === skipKeyRef.current) return;
    load();
  }, [load, refreshKey]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function clearCustomRange() {
    setCustomFrom(undefined);
    setCustomTo(undefined);
    setTimeChip('any');
  }

  const today = new Date();
  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + MAX_RANGE_DAYS);
  const customToDate = customTo ? new Date(customTo + 'T00:00:00') : undefined;
  const customFromDate = customFrom ? new Date(customFrom + 'T00:00:00') : undefined;

  const allEvents = feed?.recommended ?? [];
  const allItems = feed?.items ?? [];
  const items = allItems.slice(0, visibleCount);
  const canShowMore = allItems.length > visibleCount;

  if (!userId) return null;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <AtlasBackground />
      <View className="flex-row items-center gap-2 px-6 pb-2 pt-2">
        <View className="flex-1 flex-row items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3">
          <Search size={14} color="#8E8E98" />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search events"
            placeholderTextColor="#52525C"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            // text-[14px] not text-sm: a lineHeight on an iOS TextInput clips
            // descenders ("Yoga" lost the tail of its g).
            className="flex-1 py-2 text-[14px] text-[#F2F2F5]"
          />
          {searchInput.length > 0 ? (
            <Pressable onPress={() => setSearchInput('')} hitSlop={8}>
              <X size={14} color="#8E8E98" />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={() => setViewMode((v) => (v === 'list' ? 'map' : 'list'))}
          hitSlop={8}
          className="items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2">
          {viewMode === 'list' ? (
            <MapIcon size={16} color="#F2F2F5" />
          ) : (
            <List size={16} color="#F2F2F5" />
          )}
        </Pressable>
      </View>

      <TimeChipStrip value={timeChip} onChange={setTimeChip} />

      {timeChip === 'custom' ? (
        <View className="flex-row items-center gap-2 px-6 pb-2">
          <View className="flex-1">
            <DateTimeField
              mode="date"
              value={customFrom}
              onChange={setCustomFrom}
              placeholder="From"
              minimumDate={today}
              maximumDate={customToDate ?? maxDate}
            />
          </View>
          <View className="flex-1">
            <DateTimeField
              mode="date"
              value={customTo}
              onChange={setCustomTo}
              placeholder="To"
              minimumDate={customFromDate ?? today}
              maximumDate={maxDate}
            />
          </View>
          {customFrom || customTo ? (
            <Pressable
              onPress={clearCustomRange}
              hitSlop={8}
              accessibilityLabel="Clear date range"
              className="items-center justify-center rounded-xl border border-white/10 bg-white/5 p-3 active:opacity-70">
              <X size={14} color="#8E8E98" />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <TimeOfDayStrip value={timeOfDay} onChange={setTimeOfDay} />

      <View className="border-b border-white/5">
        <CategoryFilterStrip value={categories} onChange={setCategories} />
      </View>

      {feed === null ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#8E8E98" />
        </View>
      ) : items.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-center text-sm text-[#52525C]">
            {searchDebounced.length > 0
              ? `No matches for "${searchDebounced}".`
              : timeChip === 'custom' && (!customFrom || !customTo)
                ? 'Pick a From and To date to filter by range.'
                : 'No events match these filters. Try loosening categories or the time filters.'}
          </Text>
        </View>
      ) : viewMode === 'list' ? (
        <ScrollView
      keyboardShouldPersistTaps="handled"
          contentContainerClassName="pt-4 pb-24"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
          <RecommendedGrid
            items={items}
            userId={userId}
            interestByEventId={feed.interestByEventId}
            onInterestChange={handleInterestChange}
            onShowMore={canShowMore ? () => setVisibleCount((n) => n + PAGE_SIZE) : undefined}
          />
        </ScrollView>
      ) : (
        <DiscoverMap events={allEvents} categories={categories} />
      )}
    </SafeAreaView>
  );
}

function TimeChipStrip({ value, onChange }: { value: TimeChip; onChange: (v: TimeChip) => void }) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      horizontal
      showsHorizontalScrollIndicator={false}
      // `flexGrow: 0` prevents the strip from stretching vertically when the
      // results area collapses (no-match state). RN gives horizontal ScrollViews
      // in a flex-column parent implicit vertical flex; pin it to intrinsic.
      style={{ flexGrow: 0, flexShrink: 0, height: TIME_CHIP_STRIP_HEIGHT }}
      contentContainerStyle={{ paddingHorizontal: 12, gap: 8, paddingVertical: 8 }}>
      {TIME_CHIPS.map((c) => {
        const selected = value === c.key;
        return (
          <Pressable
            key={c.key}
            onPress={() => onChange(c.key)}
            style={{ height: TIME_CHIP_HEIGHT }}
            className={`justify-center rounded-full border px-4 ${
              selected ? 'border-[#3B7DD8] bg-[#3B7DD8]' : 'border-white/10 bg-white/5'
            }`}>
            <Text
              className={`text-[13px] font-semibold ${
                selected ? 'text-white' : 'text-[#8E8E98]'
              }`}>
              {c.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function RecommendedGrid({
  items,
  userId,
  interestByEventId,
  onInterestChange,
  onShowMore,
}: {
  items: FeedItem[];
  userId: string;
  interestByEventId: Record<string, 'going' | 'interested'>;
  onInterestChange: (eventId: string, status: 'going' | 'interested' | null) => void;
  onShowMore?: () => void;
}) {
  const columns = useMemo(() => {
    const cols: FeedItem[][] = [];
    for (let i = 0; i < items.length; i += GRID_ROWS) cols.push(items.slice(i, i + GRID_ROWS));
    return cols;
  }, [items]);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
      {columns.map((col, i) => (
        <View key={i} style={{ gap: 10 }}>
          {col.map((item) =>
            item.kind === 'series' ? (
              <SeriesCard
                key={`series:${item.series.id}`}
                series={item.series}
                occurrences={item.occurrences}
              />
            ) : (
              <DiscoverCard
                key={item.event.id}
                event={item.event}
                userId={userId}
                userInterest={interestByEventId[item.event.id] ?? null}
                onInterestChange={onInterestChange}
              />
            ),
          )}
        </View>
      ))}
      {onShowMore ? <ShowMoreColumn onPress={onShowMore} /> : null}
    </ScrollView>
  );
}

// Trailing column that matches a card's width so it slots naturally into
// the horizontal grid. Full-height (spans all 3 rows) to read as an action
// distinct from the cards.
function ShowMoreColumn({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ width: 160 }}
      className="items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-3 py-6 active:opacity-70">
      <View className="h-9 w-9 items-center justify-center rounded-full border border-[#3B7DD8]/40 bg-[#3B7DD8]/15">
        <Plus size={18} color="#3B7DD8" />
      </View>
      <Text className="text-center text-xs font-semibold text-[#F2F2F5]">Show more</Text>
      <Text className="text-center text-[10px] text-[#8E8E98]">More events like these</Text>
    </Pressable>
  );
}

function DiscoverMap({ events, categories }: { events: ExploreEvent[]; categories: Set<EventCategory> }) {
  const mapEvents = useMemo(() => {
    return events
      .filter((e) => e.latitude != null && e.longitude != null)
      .map((e) => ({
        eventId: e.id,
        title: e.title,
        date: e.date,
        venueName: e.venue_name,
        neighborhood: e.neighborhood,
        externalUrl: e.external_url,
        latitude: e.latitude as number,
        longitude: e.longitude as number,
        source: e.source,
        category: e.category,
      }));
  }, [events]);

  return (
    <EventPinMap
      events={[]}
      myOwnEvents={mapEvents}
      mode="category"
      userInterestsByEventId={{}}
      categoryFilter={categories}
    />
  );
}
