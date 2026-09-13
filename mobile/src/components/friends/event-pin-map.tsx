// react-native-maps port of the web /friends map.
//
// Marker tap opens the global EventSheet (Google Maps-style bottom sheet).
// Grouping / ranking / RSVP-badging logic mirrors the web version so the UX
// matches; pins are RN views embedded in Markers instead of Leaflet divIcons.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, Text, View } from 'react-native';
import MapView, { Marker, Region } from 'react-native-maps';

import { CategoryPin, FriendPin, PinFriend } from './event-pin';
import { PinMode } from './pin-mode-toggle';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useSession } from '@/lib/auth';
import { classifyEvent, EventCategory, getCategoryMeta } from '@/lib/event-categories';
import type { FriendActivityEvent, OwnEvent } from '@/lib/friend-graph';

type Props = {
  events: FriendActivityEvent[];
  myOwnEvents: OwnEvent[];
  mode: PinMode;
  userInterestsByEventId: Record<string, 'going' | 'interested'>;
  /** When non-empty, hide any pin whose classified category isn't in the set. */
  categoryFilter?: Set<EventCategory>;
  onLongPress?: (coord: { latitude: number; longitude: number }) => void;
  /** Bubbles the map region up so parents can do viewport-aware filtering
   *  (Explore mode's Google-Maps-style density behavior). */
  onRegionChangeComplete?: (region: Region) => void;
  /** When set (or changed), animate the map to this region. Used by Explore
   *  search to zoom-to-fit match results. */
  focusRegion?: Region | null;
};

type Grouped = {
  eventId: string;
  title: string;
  date: string;
  venueName: string | null;
  externalUrl: string | null;
  latitude: number;
  longitude: number;
  category: EventCategory;
  friends: PinFriend[];
};

const NYC_REGION: Region = {
  latitude: 40.742,
  longitude: -73.972,
  latitudeDelta: 0.15,
  longitudeDelta: 0.15,
};

// Cap for the "slight zoom-in" on marker tap: if the user is already zoomed
// closer than this, preserve their zoom and just pan. Only wide views get the
// gentle zoom-in effect.
const MAX_FOCUS_DELTA = 0.10;
// Bias the map's center southward by this fraction of the current latDelta so
// the pin lands ~30% from the top of the screen (above the 45% sheet) rather
// than dead-center under it.
const FOCUS_LAT_OFFSET_FRAC = 0.2;
const FOCUS_ANIMATE_MS = 450;

// If another pin's center is within this many screen pixels of the tapped
// pin, we surface a picker instead of opening the tapped event directly.
// Zoom-aware by construction: the check happens in screen space, so at high
// zoom pins have to be genuinely on top of each other to trigger the picker.
const OVERLAP_PX_THRESHOLD = 40;

function pixelDistanceBetween(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
  region: Region,
  w: number,
  h: number,
): number {
  const dx = ((a.longitude - b.longitude) / region.longitudeDelta) * w;
  const dy = ((b.latitude - a.latitude) / region.latitudeDelta) * h;
  return Math.sqrt(dx * dx + dy * dy);
}

function formatPickerDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

// closeness desc → photo-having first → name asc. Same as web sortFriends.
function sortFriends(a: PinFriend, b: PinFriend): number {
  if (b.closeness !== a.closeness) return b.closeness - a.closeness;
  const aHas = a.photoUrl ? 1 : 0;
  const bHas = b.photoUrl ? 1 : 0;
  if (bHas !== aHas) return bHas - aHas;
  return a.name.localeCompare(b.name);
}

function groupByEvent(events: FriendActivityEvent[], myOwnEvents: OwnEvent[]): Grouped[] {
  const map = new Map<string, Grouped>();
  for (const e of events) {
    if (e.latitude == null || e.longitude == null) continue;
    let g = map.get(e.eventId);
    if (!g) {
      g = {
        eventId: e.eventId,
        title: e.title,
        date: e.date,
        venueName: e.venueName,
        externalUrl: e.externalUrl,
        latitude: e.latitude,
        longitude: e.longitude,
        category: e.category ?? classifyEvent({ title: e.title, venueName: e.venueName, source: e.source }),
        friends: [],
      };
      map.set(e.eventId, g);
    }
    if (!g.friends.some((f) => f.id === e.friend.id)) {
      g.friends.push({
        id: e.friend.id,
        name: e.friend.name,
        photoUrl: e.friend.profilePhotoUrl,
        status: e.status,
        closeness: e.friend.closeness ?? 0,
      });
    }
  }
  // My-only events: no friends, still pinned via category.
  for (const m of myOwnEvents) {
    if (map.has(m.eventId)) continue;
    map.set(m.eventId, {
      eventId: m.eventId,
      title: m.title,
      date: m.date,
      venueName: m.venueName,
      externalUrl: m.externalUrl,
      latitude: m.latitude,
      longitude: m.longitude,
      category: m.category ?? classifyEvent({ title: m.title, venueName: m.venueName, source: m.source }),
      friends: [],
    });
  }
  for (const g of map.values()) g.friends.sort(sortFriends);
  return [...map.values()];
}

// Collapse recurring events (same title + venue) into a single pin at the
// primary date's coords. Friends attending non-primary instances get merged
// onto the primary's pin so their activity isn't lost. Primary = earliest
// upcoming instance in the group.
function dedupRecurringPins(items: Grouped[]): Grouped[] {
  const nowIso = new Date().toISOString();
  const groups = new Map<string, Grouped[]>();
  for (const g of items) {
    const key = `${g.title}||${g.venueName ?? ''}`;
    const list = groups.get(key);
    if (list) list.push(g);
    else groups.set(key, [g]);
  }

  const result: Grouped[] = [];
  for (const list of groups.values()) {
    if (list.length === 1) {
      result.push(list[0]);
      continue;
    }
    list.sort((a, b) => a.date.localeCompare(b.date));
    const upcomingIdx = list.findIndex((g) => g.date >= nowIso);
    const primary = upcomingIdx >= 0 ? list[upcomingIdx] : list[0];

    const mergedFriends: PinFriend[] = [...primary.friends];
    const seenFriendIds = new Set(mergedFriends.map((f) => f.id));
    for (const g of list) {
      if (g.eventId === primary.eventId) continue;
      for (const f of g.friends) {
        if (!seenFriendIds.has(f.id)) {
          mergedFriends.push(f);
          seenFriendIds.add(f.id);
        }
      }
    }
    mergedFriends.sort(sortFriends);
    result.push({ ...primary, friends: mergedFriends });
  }
  return result;
}

// Events at the SAME coordinate (a venue with several distinct events) would
// each render their own overlapping marker, and the map repaints an arbitrary
// one on top — so the icon + RSVP badge flickered between them. Collapse them
// to one marker whose badge represents the soonest upcoming event; a tap still
// opens the picker with every event at that spot.
type PinCluster = { rep: Grouped; members: Grouped[] };

function clusterByCoord(items: Grouped[]): PinCluster[] {
  const nowIso = new Date().toISOString();
  const byCoord = new Map<string, Grouped[]>();
  for (const g of items) {
    const key = `${g.latitude.toFixed(5)},${g.longitude.toFixed(5)}`;
    const list = byCoord.get(key);
    if (list) list.push(g);
    else byCoord.set(key, [g]);
  }
  const clusters: PinCluster[] = [];
  for (const list of byCoord.values()) {
    if (list.length === 1) {
      clusters.push({ rep: list[0], members: list });
      continue;
    }
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    // Soonest upcoming; if all are past, the one closest to now.
    const rep = sorted.find((g) => g.date >= nowIso) ?? sorted[sorted.length - 1];
    clusters.push({ rep, members: sorted });
  }
  return clusters;
}

export default function EventPinMap({
  events,
  myOwnEvents,
  mode,
  userInterestsByEventId,
  categoryFilter,
  onLongPress,
  onRegionChangeComplete,
  focusRegion,
}: Props) {
  const grouped = useMemo(() => {
    const byId = groupByEvent(events, myOwnEvents);
    // Collapse recurring events (same title + venue) into one pin so a
    // 27-day pool schedule doesn't render 27 markers piled at the same coord.
    const deduped = dedupRecurringPins(byId);
    if (!categoryFilter || categoryFilter.size === 0) return deduped;
    return deduped.filter((g) => categoryFilter.has(g.category));
  }, [events, myOwnEvents, categoryFilter]);
  // One marker per coordinate (soonest upcoming represents the stack).
  const clusters = useMemo(() => clusterByCoord(grouped), [grouped]);
  const { openEvent } = useEventSheet();
  const { session, profile } = useSession();
  const mapRef = useRef<MapView>(null);
  // Tracked via ref so pans/pinches don't rerender the marker list.
  const regionRef = useRef<Region>(NYC_REGION);

  // Overlap picker state — surfaces when a tapped pin visually overlaps
  // others so the user can disambiguate. Silent (no picker) when the tap
  // is unambiguous.
  const pickerRef = useRef<BottomSheetModal>(null);
  const [overlapEvents, setOverlapEvents] = useState<Grouped[] | null>(null);
  const windowSize = useMemo(() => Dimensions.get('window'), []);

  const focusMapOnPin = useCallback((g: Grouped) => {
    const { latitudeDelta, longitudeDelta } = regionRef.current;
    const nextLatDelta = Math.min(latitudeDelta, MAX_FOCUS_DELTA);
    const nextLngDelta = Math.min(longitudeDelta, MAX_FOCUS_DELTA);
    mapRef.current?.animateToRegion(
      {
        latitude: g.latitude - nextLatDelta * FOCUS_LAT_OFFSET_FRAC,
        longitude: g.longitude,
        latitudeDelta: nextLatDelta,
        longitudeDelta: nextLngDelta,
      },
      FOCUS_ANIMATE_MS,
    );
  }, []);

  const openWithFocus = useCallback((g: Grouped) => {
    focusMapOnPin(g);
    openEvent(g.eventId, {
      title: g.title,
      date: g.date,
      venueName: g.venueName,
      externalUrl: g.externalUrl,
      myInterest: userInterestsByEventId[g.eventId] ?? null,
      friends: g.friends,
    });
  }, [focusMapOnPin, openEvent, userInterestsByEventId]);

  useEffect(() => {
    if (focusRegion) {
      mapRef.current?.animateToRegion(focusRegion, FOCUS_ANIMATE_MS);
    }
  }, [focusRegion]);

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={NYC_REGION}
        onRegionChangeComplete={(r) => {
          regionRef.current = r;
          onRegionChangeComplete?.(r);
        }}
        onLongPress={(e) => {
          onLongPress?.(e.nativeEvent.coordinate);
        }}>

        {clusters.map((c) => {
          const g = c.rep;
          const myInterest = userInterestsByEventId[g.eventId] ?? null;
          // People mode + I'm the only person on this pin (no friends attending):
          // show my own avatar as the single-friend pin instead of falling back
          // to the category icon. Otherwise People mode looks half-Type/half-
          // People which is confusing.
          const meAsFriend: PinFriend | null =
            mode === 'people' && g.friends.length === 0 && myInterest && session
              ? {
                  id: session.user.id,
                  name: profile?.name ?? 'You',
                  photoUrl: profile?.profile_photo_url ?? null,
                  status: myInterest,
                  closeness: 0,
                }
              : null;
          const pinFriends = meAsFriend ? [meAsFriend] : g.friends;
          const useCategory = mode === 'category' || pinFriends.length === 0;
          return (
            <Marker
              key={g.eventId}
              coordinate={{ latitude: g.latitude, longitude: g.longitude }}
              onPress={() => {
                // The picker lists every event at this exact spot (the cluster's
                // members) plus any other pins within OVERLAP_PX_THRESHOLD at the
                // current zoom. Only one member and nothing nearby → open direct.
                const region = regionRef.current;
                const nearby = clusters.filter(
                  (o) =>
                    o.rep.eventId !== c.rep.eventId &&
                    pixelDistanceBetween(o.rep, c.rep, region, windowSize.width, windowSize.height) <
                      OVERLAP_PX_THRESHOLD,
                );
                const members = [c, ...nearby].flatMap((x) => x.members);
                if (members.length === 1) {
                  openWithFocus(g);
                  return;
                }
                focusMapOnPin(g);
                setOverlapEvents(members);
                pickerRef.current?.present();
              }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}>
              {useCategory ? (
                <CategoryPin category={g.category} userInterest={myInterest} />
              ) : (
                <FriendPin friends={pinFriends} userInterest={myInterest} />
              )}
            </Marker>
          );
        })}
      </MapView>

      {/* Overlap picker — only surfaces when a tapped pin visually overlaps
          others. Silent for the common case (no overlap). */}
      <BottomSheetModal
        ref={pickerRef}
        snapPoints={['40%']}
        enablePanDownToClose
        onDismiss={() => setOverlapEvents(null)}
        backgroundStyle={{ backgroundColor: '#0F1523' }}
        handleIndicatorStyle={{ backgroundColor: '#52525C' }}
        backdropComponent={(props) => (
          <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} pressBehavior="close" />
        )}>
        <BottomSheetView style={{ paddingHorizontal: 20, paddingBottom: 40 }}>
          <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#52525C]">
            {overlapEvents?.length ?? 0} events here
          </Text>
          <View className="gap-2">
            {overlapEvents?.map((g) => {
              const meta = getCategoryMeta(g.category);
              const CategoryIcon = meta.icon;
              return (
                <Pressable
                  key={g.eventId}
                  onPress={() => {
                    pickerRef.current?.dismiss();
                    // Delay so the picker finishes animating out before the
                    // event sheet animates in — avoids a visual collision.
                    setTimeout(() => openWithFocus(g), 300);
                  }}
                  className="flex-row items-center gap-3 rounded-xl border border-white/8 bg-[#080D16] px-4 py-3 active:bg-white/5">
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: meta.color,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <CategoryIcon size={14} color="#fff" strokeWidth={2.5} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} className="text-sm font-semibold text-[#F2F2F5]">
                      {g.title}
                    </Text>
                    <Text className="text-xs text-[#8E8E98]">
                      {formatPickerDate(g.date)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </BottomSheetView>
      </BottomSheetModal>
    </View>
  );
}
