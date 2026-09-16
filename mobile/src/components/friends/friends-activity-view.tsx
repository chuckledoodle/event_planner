// Orchestrates the friends map: loads activity feed on mount, filters by the
// selected week, and hosts the map + floating chrome (pin-mode toggle,
// slider, optional create-event FAB).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CategoryFilterStrip from './category-filter-strip';
import EventPinMap from './event-pin-map';
import FriendScopeToggle, { FriendScope } from './friend-scope-toggle';
import PinModeToggle, { PinMode } from './pin-mode-toggle';
import TimeSlider from './time-slider';

import { useEventSheet } from '@/components/events/event-sheet-context';
import OneTimeHint from '@/components/ui/one-time-hint';
import { useOneTimeHint } from '@/hooks/use-one-time-hint';
import { useRefreshOnReturn } from '@/hooks/use-refresh-on-return';
import type { EventCategory } from '@/lib/event-categories';
import { loadFriendActivityFeed, type FeedResult } from '@/lib/friend-graph';
import { supabase } from '@/lib/supabase';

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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topChromeOffset = insets.top + 8;
  // Slider hugs the tab bar (no gap); FAB anchors 60pt above that.
  const bottomChromeOffset = insets.bottom + TAB_BAR_HEIGHT;
  const { refreshKey, focusCreated, setFocusCreated } = useEventSheet();

  const [feed, setFeed] = useState<FeedResult | null>(null);
  const [focusRegion, setFocusRegion] = useState<Region | null>(null);
  const [selectedWeek, setSelectedWeek] = useState(0);
  const [pinMode, setPinMode] = useState<PinMode>('category');
  // 'friends' (default) narrows to events at least one direct friend is
  // interested/going to; 'network' also includes friends-of-friends.
  const [friendScope, setFriendScope] = useState<FriendScope>('friends');
  const [categoryFilter, setCategoryFilter] = useState<Set<EventCategory>>(() => new Set());
  // No-friends hint: shown while friendCount is 0, until dismissed (X, a tap
  // anywhere, or the Add friends button). Dismissal is remembered per user;
  // undefined = flag still loading, so a returning user never sees a flash.
  const [hintDismissed, setHintDismissed] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(`no_friends_hint_dismissed:${myUserId}`).then((v) => {
      if (!cancelled) setHintDismissed(v === 'true');
    });
    return () => { cancelled = true; };
  }, [myUserId]);
  function dismissHint() {
    setHintDismissed(true);
    AsyncStorage.setItem(`no_friends_hint_dismissed:${myUserId}`, 'true').catch(() => {});
  }
  // Long-press is the one gesture nobody discovers on their own. One-time
  // hint above the FAB, held back while the no-friends card is up.
  const longPressHint = useOneTimeHint('map_long_press', myUserId);
  // Fresh-on-return: friends' RSVPs aren't pushed live; the map catches up when
  // the tab or the app comes back after STALE_AFTER_MS. `load` is declared
  // below, so the hook reaches it through a ref.
  const loadRef = useRef<() => Promise<void>>(async () => {});
  const markLoaded = useRefreshOnReturn(() => { void loadRef.current(); });

  const load = useCallback(async () => {
    const result = await loadFriendActivityFeed(myUserId);
    setFeed(result);
    markLoaded();
  }, [myUserId, markLoaded]);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // Refetch when the event sheet reports a change (RSVP toggled inside).
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // Belt-and-suspenders Realtime: any friendship insert/update/delete that
  // touches me (requester or addressee) → refetch the map. Ensures a newly
  // accepted friend's RSVPs appear immediately without depending on every
  // call site to remember bumpRefresh().
  useEffect(() => {
    if (!myUserId) return;
    const channels = [
      supabase
        .channel(`friendships-map-req:${myUserId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'friendships', filter: `requester_id=eq.${myUserId}` },
          () => load(),
        )
        .subscribe(),
      supabase
        .channel(`friendships-map-add:${myUserId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'friendships', filter: `addressee_id=eq.${myUserId}` },
          () => load(),
        )
        .subscribe(),
    ];
    return () => {
      channels.forEach((c) => supabase.removeChannel(c));
    };
  }, [myUserId, load]);

  // After user creates an event, jump the map to it: Friends mode, correct
  // week, centered on the pin. Only acts if the event falls within the
  // slider's visible range; otherwise the create still succeeds and the
  // event detail sheet still opens, we just don't move the map.
  // The map move is applied during render, keyed on the signal's identity
  // (seen starts null so a signal already set at mount is honoured too).
  // Consuming the signal is a write to the provider's state, which must
  // stay in an effect.
  const [seenFocus, setSeenFocus] = useState<typeof focusCreated>(null);
  if (focusCreated !== seenFocus) {
    setSeenFocus(focusCreated);
    if (focusCreated) {
      const { start: firstWeekStart } = getWeekBounds(0);
      const msPerWeek = 7 * 24 * 60 * 60 * 1000;
      const weekIndex = Math.floor(
        (new Date(focusCreated.date).getTime() - firstWeekStart.getTime()) / msPerWeek,
      );
      if (weekIndex >= 0 && weekIndex < TOTAL_WEEKS) {
        setSelectedWeek(weekIndex);
        setFocusRegion({
          latitude: focusCreated.latitude,
          longitude: focusCreated.longitude,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        });
      }
    }
  }
  useEffect(() => {
    if (focusCreated) setFocusCreated(null);
  }, [focusCreated, setFocusCreated]);

  const { start, end } = useMemo(() => getWeekBounds(selectedWeek), [selectedWeek]);

  // Effective window start: for the current week, hide events that already
  // started (past-events shouldn't show on the map). For future weeks, the
  // Sunday-of-week start is already >= now, so max() is a no-op.
  const effectiveStart = useMemo(() => {
    const now = new Date();
    return start > now ? start : now;
  }, [start]);

  // Event ids that at least one *direct* friend is interested/going to. Used
  // to narrow the map when friendScope is 'friends' (excludes FoF-only events).
  const friendAttendedEventIds = useMemo(
    () => new Set((feed?.activityEvents ?? []).filter((e) => e.isFriend).map((e) => e.eventId)),
    [feed]
  );

  const weekEvents = useMemo(
    () => (feed?.activityEvents ?? []).filter((e) => {
      const d = new Date(e.date);
      if (d < effectiveStart || d >= end) return false;
      if (friendScope === 'friends' && !friendAttendedEventIds.has(e.eventId)) return false;
      return true;
    }),
    [feed, effectiveStart, end, friendScope, friendAttendedEventIds]
  );

  const weekMyOwn = useMemo(
    () => (feed?.myOwnEvents ?? []).filter((e) => {
      const d = new Date(e.date);
      return d >= effectiveStart && d < end;
    }),
    [feed, effectiveStart, end]
  );

  if (!feed) {
    return (
      <View className="flex-1 items-center justify-center bg-[#080D16]">
        <ActivityIndicator color="#8E8E98" />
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
        focusRegion={focusRegion}
      />

      {/* No friends yet: the map is empty by definition, so say what fills
          it and where to go. Replaces the one-time welcome modal (2026-09-11).
          The transparent full-screen Pressable makes "tap anywhere" dismiss;
          it sits below the chrome in z-order so the toggles keep working. */}
      {feed.friendCount === 0 && hintDismissed === false ? (
        <Pressable onPress={dismissHint} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <View pointerEvents="box-none" style={{ position: 'absolute', left: 24, right: 24, top: '34%' }}>
            <View className="rounded-2xl border border-white/10 bg-[#0F1523]/95 p-4 pr-10">
              <Pressable
                onPress={dismissHint}
                hitSlop={10}
                style={{ position: 'absolute', top: 10, right: 10 }}
                className="h-6 w-6 items-center justify-center rounded-full bg-white/10 active:bg-white/20">
                <X size={14} color="#F2F2F5" />
              </Pressable>
              <Text className="text-base font-semibold text-[#F2F2F5]">Add friends to see their plans here</Text>
              <Text className="mt-1 text-xs leading-relaxed text-[#8E8E98]">
                Events your friends are going to show up on this map. Discover has events for you in the meantime.
              </Text>
              <Pressable
                onPress={() => {
                  dismissHint();
                  router.replace({ pathname: '/(app)/profile', params: { tab: 'friends' } });
                }}
                className="mt-3 self-start rounded-xl bg-[#3B7DD8] px-4 py-2 active:opacity-80">
                <Text className="text-sm font-semibold text-white">Add friends</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      ) : null}

      <View
        style={{ position: 'absolute', left: 12, right: 12, top: topChromeOffset }}
        className="flex-row items-center justify-between">
        <FriendScopeToggle value={friendScope} onChange={setFriendScope} />
        <PinModeToggle value={pinMode} onChange={setPinMode} />
      </View>


      {/* Category quick filter — sits below the pin-mode toggle. Horizontal
          scroll so all 15 categories are reachable without a modal. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: topChromeOffset + 40 }}>
        <CategoryFilterStrip value={categoryFilter} onChange={setCategoryFilter} />
      </View>

      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: bottomChromeOffset,
        }}
        className="rounded-xl border border-white/10 bg-[#0F1523]/90 px-3 py-2">
        <TimeSlider value={selectedWeek} onChange={setSelectedWeek} totalWeeks={TOTAL_WEEKS} />
      </View>

      {onCreateEvent && longPressHint.visible && !(feed.friendCount === 0 && hintDismissed === false) ? (
        <OneTimeHint
          text="Long-press anywhere on the map to create an event right there."
          onDismiss={longPressHint.dismiss}
          style={{ position: 'absolute', right: 16, bottom: bottomChromeOffset + 60 + 56 + 10, maxWidth: 280 }}
        />
      ) : null}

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
