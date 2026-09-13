// Web map (Expo Web target) — react-leaflet port of event-pin-map.tsx.
// Metro resolves this file instead of the native react-native-maps version
// when Platform is 'web'. Same Props contract as the native component so
// consumers (friends-activity-view, discover) are platform-agnostic.
//
// Grouping / dedup / category-filter logic mirrors the native file. Marker tap
// opens the shared EventSheet (same UX as native); long-press (contextmenu)
// bubbles up for create-event; moveend reports the region for viewport-aware
// filtering; focusRegion flies the map to a target.

import 'leaflet/dist/leaflet.css';
import './leaflet-pins.css';

import { useCallback, useEffect, useMemo } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

import { buildCategoryPinIcon, buildFriendPinIcon, type PinFriend } from './leaflet-pins.web';
import { PinMode } from './pin-mode-toggle';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useSession } from '@/lib/auth';
import { classifyEvent, EventCategory } from '@/lib/event-categories';
import type { FriendActivityEvent, OwnEvent } from '@/lib/friend-graph';

// Structural match for react-native-maps' Region (native passes this shape).
type Region = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

type Props = {
  events: FriendActivityEvent[];
  myOwnEvents: OwnEvent[];
  mode: PinMode;
  userInterestsByEventId: Record<string, 'going' | 'interested'>;
  categoryFilter?: Set<EventCategory>;
  onLongPress?: (coord: { latitude: number; longitude: number }) => void;
  onRegionChangeComplete?: (region: Region) => void;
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

const NYC_CENTER: [number, number] = [40.742, -73.972];
const NYC_ZOOM = 12;

// Basemap: Mapbox Light (muted, so the event pins stay salient) when a public
// token is configured; otherwise fall back to keyless OpenStreetMap so the map
// always renders. EXPO_PUBLIC_MAPBOX_TOKEN is inlined at build time.
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
const BASEMAP = MAPBOX_TOKEN
  ? {
      url: `https://api.mapbox.com/styles/v1/mapbox/light-v11/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`,
      attribution:
        '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      tileSize: 512,
      zoomOffset: -1,
    }
  : {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      tileSize: 256,
      zoomOffset: 0,
    };

// closeness desc → photo-having first → name asc. Same as native sortFriends.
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

// Collapse recurring events (same title + venue) into a single primary pin,
// merging non-primary friends onto it. Same as native dedupRecurringPins.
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
    const seen = new Set(mergedFriends.map((f) => f.id));
    for (const g of list) {
      if (g.eventId === primary.eventId) continue;
      for (const f of g.friends) {
        if (!seen.has(f.id)) {
          mergedFriends.push(f);
          seen.add(f.id);
        }
      }
    }
    mergedFriends.sort(sortFriends);
    result.push({ ...primary, friends: mergedFriends });
  }
  return result;
}

// Rough Region → Leaflet zoom (inverse of the web-mercator tile math). Used so
// focusRegion's latitudeDelta maps to a sensible zoom level.
function deltaToZoom(latitudeDelta: number): number {
  const z = Math.log2(360 / Math.max(latitudeDelta, 0.0001));
  return Math.min(18, Math.max(3, Math.round(z)));
}

// Bridges Leaflet's imperative map events to the component's callbacks.
function MapEventBridge({
  onLongPress,
  onRegionChangeComplete,
}: {
  onLongPress?: (coord: { latitude: number; longitude: number }) => void;
  onRegionChangeComplete?: (region: Region) => void;
}) {
  const map = useMapEvents({
    contextmenu(e) {
      onLongPress?.({ latitude: e.latlng.lat, longitude: e.latlng.lng });
    },
    moveend() {
      if (!onRegionChangeComplete) return;
      const c = map.getCenter();
      const b = map.getBounds();
      onRegionChangeComplete({
        latitude: c.lat,
        longitude: c.lng,
        latitudeDelta: Math.abs(b.getNorth() - b.getSouth()),
        longitudeDelta: Math.abs(b.getEast() - b.getWest()),
      });
    },
  });
  return null;
}

// Leaflet computes its size once at init; inside a flex layout the container
// can still be settling then, leaving the map mis-sized until the user pans
// (a classic Leaflet bug). Force a recompute after mount and on window resize.
function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    const t0 = setTimeout(fix, 0);
    const t1 = setTimeout(fix, 250);
    window.addEventListener('resize', fix);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      window.removeEventListener('resize', fix);
    };
  }, [map]);
  return null;
}

// Flies the map when focusRegion changes (Explore search zoom-to-fit).
function FocusController({ focusRegion }: { focusRegion?: Region | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focusRegion) return;
    map.flyTo(
      [focusRegion.latitude, focusRegion.longitude],
      deltaToZoom(focusRegion.latitudeDelta),
      { duration: 0.45 },
    );
  }, [focusRegion, map]);
  return null;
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
  const { openEvent } = useEventSheet();
  const { session, profile } = useSession();

  const grouped = useMemo(() => {
    const deduped = dedupRecurringPins(groupByEvent(events, myOwnEvents));
    if (!categoryFilter || categoryFilter.size === 0) return deduped;
    return deduped.filter((g) => categoryFilter.has(g.category));
  }, [events, myOwnEvents, categoryFilter]);
  // Events at the same coordinate collapse to one marker (soonest upcoming),
  // so the badge doesn't flicker between stacked pins. Mirrors native
  // clusterByCoord; web has no picker, so a click opens the representative.
  const clusters = useMemo(() => {
    const nowIso = new Date().toISOString();
    const byCoord = new Map<string, Grouped[]>();
    for (const g of grouped) {
      const key = `${g.latitude.toFixed(5)},${g.longitude.toFixed(5)}`;
      const list = byCoord.get(key);
      if (list) list.push(g);
      else byCoord.set(key, [g]);
    }
    return [...byCoord.values()].map((list) => {
      if (list.length === 1) return list[0];
      const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
      return sorted.find((g) => g.date >= nowIso) ?? sorted[sorted.length - 1];
    });
  }, [grouped]);

  const openWithSheet = useCallback(
    (g: Grouped) => {
      openEvent(g.eventId, {
        title: g.title,
        date: g.date,
        venueName: g.venueName,
        externalUrl: g.externalUrl,
        myInterest: userInterestsByEventId[g.eventId] ?? null,
        friends: g.friends,
      });
    },
    [openEvent, userInterestsByEventId],
  );

  return (
    // `isolation: isolate` traps Leaflet's internal pane/control z-indexes
    // (tiles 200, controls 1000, …) inside this stacking context, so the
    // absolutely-positioned overlay controls rendered as siblings of this
    // map (toggles, slider, category strip, FAB) always paint above it.
    // Without this they get covered once a zoom animation settles.
    <div style={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative', zIndex: 0, isolation: 'isolate' }}>
      <MapContainer
        center={NYC_CENTER}
        zoom={NYC_ZOOM}
        zoomControl
        scrollWheelZoom
        style={{ height: '100%', width: '100%', background: '#e8e0d2' }}>
        <TileLayer
          attribution={BASEMAP.attribution}
          url={BASEMAP.url}
          tileSize={BASEMAP.tileSize}
          zoomOffset={BASEMAP.zoomOffset}
          maxZoom={19}
        />
        <InvalidateOnResize />
        <MapEventBridge onLongPress={onLongPress} onRegionChangeComplete={onRegionChangeComplete} />
        <FocusController focusRegion={focusRegion} />

        {clusters.map((g) => {
          const myInterest = userInterestsByEventId[g.eventId] ?? null;
          // People mode + I'm the only one on this pin: show my own avatar
          // rather than falling back to the category icon (matches native).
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
          const icon = useCategory
            ? buildCategoryPinIcon(g.category, myInterest)
            : buildFriendPinIcon(pinFriends, myInterest);
          return (
            <Marker
              key={g.eventId}
              position={[g.latitude, g.longitude]}
              icon={icon}
              eventHandlers={{ click: () => openWithSheet(g) }}
            />
          );
        })}
      </MapContainer>
    </div>
  );
}
