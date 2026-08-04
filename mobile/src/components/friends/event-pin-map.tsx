// react-native-maps port of the web /friends map.
//
// Grouping / ranking / RSVP-badging logic mirrors components/friends/event-pin-map.tsx
// so the UX matches web. Difference: pins are RN views embedded in Markers instead
// of Leaflet divIcons, and marker tap opens a bottom sheet instead of a Popup.

import { useMemo, useState } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Region } from 'react-native-maps';

import EventPopupSheet, { PopupEvent } from './event-popup-sheet';
import { CategoryPin, FriendPin, PinFriend } from './event-pin';
import { PinMode } from './pin-mode-toggle';

import { classifyEvent, EventCategory } from '@/lib/event-categories';
import type { FriendActivityEvent, OwnEvent } from '@/lib/friend-graph';

type Props = {
  events: FriendActivityEvent[];
  myOwnEvents: OwnEvent[];
  mode: PinMode;
  myUserId: string;
  userInterestsByEventId: Record<string, 'going' | 'interested'>;
  onInterestChange: () => void;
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
        category: classifyEvent({ title: e.title, venueName: e.venueName, source: e.source }),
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
      category: classifyEvent({ title: m.title, venueName: m.venueName, source: m.source }),
      friends: [],
    });
  }
  for (const g of map.values()) g.friends.sort(sortFriends);
  return [...map.values()];
}

export default function EventPinMap({
  events,
  myOwnEvents,
  mode,
  myUserId,
  userInterestsByEventId,
  onInterestChange,
}: Props) {
  const grouped = useMemo(() => groupByEvent(events, myOwnEvents), [events, myOwnEvents]);
  const [selected, setSelected] = useState<Grouped | null>(null);

  const popupEvent: PopupEvent | null = selected
    ? {
        eventId: selected.eventId,
        title: selected.title,
        venueName: selected.venueName,
        date: selected.date,
        externalUrl: selected.externalUrl,
        friends: selected.friends,
      }
    : null;

  return (
    <View style={{ flex: 1 }}>
      <MapView style={{ flex: 1 }} initialRegion={NYC_REGION}>
        {grouped.map((g) => {
          const myInterest = userInterestsByEventId[g.eventId] ?? null;
          const useCategory = mode === 'category' || g.friends.length === 0;
          return (
            <Marker
              key={g.eventId}
              coordinate={{ latitude: g.latitude, longitude: g.longitude }}
              onPress={() => setSelected(g)}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}>
              {useCategory ? (
                <CategoryPin category={g.category} userInterest={myInterest} />
              ) : (
                <FriendPin friends={g.friends} userInterest={myInterest} />
              )}
            </Marker>
          );
        })}
      </MapView>
      <EventPopupSheet
        event={popupEvent}
        myUserId={myUserId}
        userInterest={selected ? userInterestsByEventId[selected.eventId] ?? null : null}
        onClose={() => setSelected(null)}
        onInterestChange={() => {
          onInterestChange();
          setSelected(null);
        }}
      />
    </View>
  );
}
