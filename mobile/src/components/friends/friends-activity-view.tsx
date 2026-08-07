// Orchestrates the friends map: loads activity feed on mount, filters by the
// selected week, and hosts the map + floating chrome (pin-mode toggle,
// slider, optional create-event FAB).

import { Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AtlasModeToggle, { AtlasMode } from './atlas-mode-toggle';
import CategoryFilterStrip from './category-filter-strip';
import EventPinMap from './event-pin-map';
import ExploreSearchBar from './explore-search-bar';
import PinModeToggle, { PinMode } from './pin-mode-toggle';
import TimeSlider from './time-slider';

import { useEventSheet } from '@/components/events/event-sheet-context';
import type { EventCategory } from '@/lib/event-categories';
import { loadExploreCandidates, type ExploreCandidate } from '@/lib/explore-mode';
import { loadFriendActivityFeed, type FeedResult } from '@/lib/friend-graph';

const EXPLORE_TOP_N = 30;
const REGION_DEBOUNCE_MS = 300;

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
  const { refreshKey, focusCreated, setFocusCreated } = useEventSheet();

  const [feed, setFeed] = useState<FeedResult | null>(null);
  const [exploreCandidates, setExploreCandidates] = useState<ExploreCandidate[] | null>(null);
  const [visibleRegion, setVisibleRegion] = useState<Region | null>(null);
  const [focusRegion, setFocusRegion] = useState<Region | null>(null);
  const regionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedWeek, setSelectedWeek] = useState(0);
  const [atlasMode, setAtlasMode] = useState<AtlasMode>('friends');
  const [pinMode, setPinMode] = useState<PinMode>('category');
  const [categoryFilter, setCategoryFilter] = useState<Set<EventCategory>>(() => new Set());
  const [exploreSearch, setExploreSearch] = useState('');

  useEffect(() => () => {
    if (regionDebounceRef.current) clearTimeout(regionDebounceRef.current);
  }, []);

  const handleRegionChangeComplete = useCallback((r: Region) => {
    if (regionDebounceRef.current) clearTimeout(regionDebounceRef.current);
    regionDebounceRef.current = setTimeout(() => setVisibleRegion(r), REGION_DEBOUNCE_MS);
  }, []);

  const load = useCallback(async () => {
    const result = await loadFriendActivityFeed(myUserId);
    setFeed(result);
  }, [myUserId]);

  // Refetch when the event sheet reports a change (RSVP toggled inside).
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // After user creates an event, jump the map to it: Friends mode, correct
  // week, centered on the pin. Only acts if the event falls within the
  // slider's visible range; otherwise the create still succeeds and the
  // event detail sheet still opens, we just don't move the map.
  useEffect(() => {
    if (!focusCreated) return;
    const { start: firstWeekStart } = getWeekBounds(0);
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;
    const weekIndex = Math.floor(
      (new Date(focusCreated.date).getTime() - firstWeekStart.getTime()) / msPerWeek,
    );
    if (weekIndex >= 0 && weekIndex < TOTAL_WEEKS) {
      setAtlasMode('friends');
      setSelectedWeek(weekIndex);
      setFocusRegion({
        latitude: focusCreated.latitude,
        longitude: focusCreated.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      });
    }
    setFocusCreated(null);
  }, [focusCreated, setFocusCreated]);

  const { start, end } = useMemo(() => getWeekBounds(selectedWeek), [selectedWeek]);

  // Explore-mode candidate load: on mode/week/category/search change (and when
  // the event sheet reports an RSVP change so newly-RSVP'd events drop out).
  useEffect(() => {
    if (atlasMode !== 'explore') return;
    let cancelled = false;
    setExploreCandidates(null);
    loadExploreCandidates(myUserId, start, end, categoryFilter, exploreSearch).then((rows) => {
      if (!cancelled) setExploreCandidates(rows);
    });
    return () => { cancelled = true; };
  }, [atlasMode, myUserId, start, end, categoryFilter, exploreSearch, refreshKey]);

  // Reset search when leaving Explore so re-entering isn't stuck on a stale query.
  useEffect(() => {
    if (atlasMode !== 'explore') setExploreSearch('');
  }, [atlasMode]);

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

  const isExplore = atlasMode === 'explore';
  const isSearching = isExplore && exploreSearch.length > 0;
  // Explore mode: no friend attendance context, always render category-colored
  // pins. Viewport-aware top-N: filter candidates to the current map bounding
  // box, then take the top N by score. Zoom in → smaller box → lower-scored
  // local pins surface (Google-Maps density feel). When searching, viewport
  // is overridden — search is explicit intent, don't hide off-screen matches.
  const exploreVisible = useMemo<ExploreCandidate[]>(() => {
    if (!isExplore) return [];
    const cs = exploreCandidates ?? [];
    if (isSearching) return cs.slice(0, EXPLORE_TOP_N);
    if (!visibleRegion) return cs.slice(0, EXPLORE_TOP_N);
    const { latitude, longitude, latitudeDelta, longitudeDelta } = visibleRegion;
    const minLat = latitude - latitudeDelta / 2;
    const maxLat = latitude + latitudeDelta / 2;
    const minLng = longitude - longitudeDelta / 2;
    const maxLng = longitude + longitudeDelta / 2;
    return cs
      .filter((c) => c.latitude >= minLat && c.latitude <= maxLat && c.longitude >= minLng && c.longitude <= maxLng)
      .slice(0, EXPLORE_TOP_N);
  }, [isExplore, isSearching, exploreCandidates, visibleRegion]);

  // Zoom-to-fit when a search resolves: compute the bounding box from the
  // candidate list (not exploreVisible — that memo re-fires on viewport
  // change, which would otherwise loop against animateToRegion). Skip on
  // empty results so we keep the map put.
  useEffect(() => {
    if (!isSearching) return;
    const list = (exploreCandidates ?? []).slice(0, EXPLORE_TOP_N);
    if (list.length === 0) return;
    let minLat = list[0].latitude;
    let maxLat = list[0].latitude;
    let minLng = list[0].longitude;
    let maxLng = list[0].longitude;
    for (const c of list) {
      if (c.latitude < minLat) minLat = c.latitude;
      if (c.latitude > maxLat) maxLat = c.latitude;
      if (c.longitude < minLng) minLng = c.longitude;
      if (c.longitude > maxLng) maxLng = c.longitude;
    }
    const latSpan = Math.max(maxLat - minLat, 0.01);
    const lngSpan = Math.max(maxLng - minLng, 0.01);
    setFocusRegion({
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: latSpan * 1.4,
      longitudeDelta: lngSpan * 1.4,
    });
  }, [isSearching, exploreCandidates]);

  if (!feed) {
    return (
      <View className="flex-1 items-center justify-center bg-[#080D16]">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  const events = isExplore ? [] : weekEvents;
  const myOwnEvents = isExplore ? exploreVisible : weekMyOwn;
  const effectivePinMode: PinMode = isExplore ? 'category' : pinMode;
  const interestsMap = isExplore ? {} : feed.userInterestsByEventId;

  const showEmptyFriendsOverlay = !isExplore && feed.friendCount === 0;

  return (
    <View className="flex-1 bg-[#080D16]">
      <EventPinMap
        events={events}
        myOwnEvents={myOwnEvents}
        mode={effectivePinMode}
        userInterestsByEventId={interestsMap}
        categoryFilter={categoryFilter}
        onLongPress={onMapLongPress}
        onRegionChangeComplete={isExplore ? handleRegionChangeComplete : undefined}
        focusRegion={focusRegion}
      />

      <View
        style={{ position: 'absolute', left: 12, right: 12, top: topChromeOffset }}
        className="flex-row items-center justify-between">
        <AtlasModeToggle value={atlasMode} onChange={setAtlasMode} />
        {isExplore ? (
          <ExploreSearchBar onChange={setExploreSearch} />
        ) : (
          <PinModeToggle value={pinMode} onChange={setPinMode} />
        )}
      </View>

      {showEmptyFriendsOverlay ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: '35%' }}
          className="items-center gap-2 px-8">
          <Text className="text-2xl">👥</Text>
          <Text className="text-center text-sm font-medium text-[#F2F2F5]">
            Add friends to see where your crew is going
          </Text>
          <Text className="text-center text-xs text-[#52525C]">
            Or tap Explore above to browse events nearby.
          </Text>
        </View>
      ) : null}

      {/* Category quick filter — sits below the pin-mode toggle. Horizontal
          scroll so all 15 categories are reachable without a modal. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: topChromeOffset + 40 }}>
        <CategoryFilterStrip value={categoryFilter} onChange={setCategoryFilter} />
      </View>

      <View
        pointerEvents={isSearching ? 'none' : 'auto'}
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: bottomChromeOffset,
          opacity: isSearching ? 0.4 : 1,
        }}
        className="rounded-xl border border-white/10 bg-[#0F1523]/90 px-3 py-2">
        <TimeSlider value={selectedWeek} onChange={setSelectedWeek} totalWeeks={TOTAL_WEEKS} />
        {isSearching ? (
          <Text className="mt-1 text-center text-[10px] font-medium uppercase tracking-wider text-[#8E8E98]">
            Searching next 6 months
          </Text>
        ) : null}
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
