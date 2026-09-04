// Orchestrates the friends map: loads activity feed on mount, filters by the
// selected week, and hosts the map + floating chrome (pin-mode toggle,
// slider, optional create-event FAB).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Plus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, Text, View } from 'react-native';
import type { Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CategoryFilterStrip from './category-filter-strip';
import EventPinMap from './event-pin-map';
import FriendScopeToggle, { FriendScope } from './friend-scope-toggle';
import PinModeToggle, { PinMode } from './pin-mode-toggle';
import TimeSlider from './time-slider';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { isProfileComplete, useSession } from '@/lib/auth';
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
  const { session, profile } = useSession();
  // Greet by first name only when the profile holds a real one. An Apple user
  // who shared no name still has the email prefix seeded here, and "Welcome,
  // shjhm99nnt" is colder than no name at all.
  const firstName =
    profile && isProfileComplete(profile.name, session?.user.email ?? '')
      ? profile.name.trim().split(/\s+/)[0]
      : null;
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
  // Welcome modal state — persistent per user via AsyncStorage. Undefined
  // while the flag is loading (don't flash the modal for a returning user);
  // true = never shown or explicitly reset; false = already dismissed.
  const [welcomeVisible, setWelcomeVisible] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(`welcome_seen:${myUserId}`).then((v) => {
      if (!cancelled) setWelcomeVisible(v !== 'true');
    });
    return () => { cancelled = true; };
  }, [myUserId]);

  async function dismissWelcome() {
    setWelcomeVisible(false);
    await AsyncStorage.setItem(`welcome_seen:${myUserId}`, 'true');
  }

  const load = useCallback(async () => {
    const result = await loadFriendActivityFeed(myUserId);
    setFeed(result);
  }, [myUserId]);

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
  useEffect(() => {
    if (!focusCreated) return;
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
    setFocusCreated(null);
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

      <View
        style={{ position: 'absolute', left: 12, right: 12, top: topChromeOffset }}
        className="flex-row items-center justify-between">
        <FriendScopeToggle value={friendScope} onChange={setFriendScope} />
        <PinModeToggle value={pinMode} onChange={setPinMode} />
      </View>

      <Modal
        transparent
        animationType="fade"
        visible={welcomeVisible === true}
        onRequestClose={dismissWelcome}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 24,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
          }}>
          <View
            style={{
              width: '100%',
              maxWidth: 360,
              backgroundColor: '#0F1523',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.1)',
              borderRadius: 24,
              padding: 24,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.4,
              shadowRadius: 24,
            }}>
            <Text className="mb-5 text-center text-xl font-semibold text-[#F2F2F5]">
              {firstName ? `Welcome, ${firstName}` : 'Welcome'}
            </Text>

            <View className="items-center gap-3">
              <Image
                source={require('@/assets/images/icon.png')}
                style={{ width: 72, height: 72, borderRadius: 16 }}
              />
              <Text className="text-2xl font-bold text-[#F2F2F5]">Our Atlas</Text>
              <Text className="text-center text-sm text-[#8E8E98]">
                Meet up with Friends or Friends-of-Friends. Do stuff near you.
              </Text>
            </View>

            <Text className="mt-6 text-center text-base leading-relaxed text-[#F2F2F5]">
              Add friends or discover new events to get started!
            </Text>

            <View className="mt-5 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
              <Text className="text-[11px] leading-relaxed text-[#8E8E98]">
                💡 Add friends from <Text className="text-[#F2F2F5]">Profile → Friends</Text> to see their events on the map.
              </Text>
            </View>

            <Pressable
              onPress={dismissWelcome}
              className="mt-5 rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
              <Text className="text-center text-base font-semibold text-white">Got it</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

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
