// Home = Friends activity map. Edge-to-edge (extends behind status bar,
// Google Maps style). Long-pressing the map drops a pin and opens the
// create-event sheet with the exact coords + auto-resolved neighborhood.
// Friends management lives in the Profile tab.

import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import CreateEventSheet, { LocationHint } from '@/components/explore/create-event-sheet';
import FriendsActivityView from '@/components/friends/friends-activity-view';
import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function FriendsScreen() {
  const { session } = useSession();
  const myUserId = session?.user.id;
  const createSheetRef = useRef<BottomSheetModal>(null);
  const [hint, setHint] = useState<LocationHint | null>(null);

  async function handleMapLongPress(coord: { latitude: number; longitude: number }) {
    // Reverse-geocode via the geocode Edge Function's short-circuit path:
    // when lat/lng are passed it only does the polygon lookup, no Mapbox.
    const { data, error } = await supabase.functions.invoke('geocode', {
      body: { latitude: coord.latitude, longitude: coord.longitude },
    });
    const nb = !error && data && typeof (data as { neighborhood?: unknown }).neighborhood === 'string'
      ? (data as { neighborhood: string }).neighborhood
      : null;
    setHint({ latitude: coord.latitude, longitude: coord.longitude, neighborhood: nb });
    createSheetRef.current?.present();
  }

  if (!myUserId) return null;

  return (
    <View className="flex-1 bg-[#080D16]">
      <FriendsActivityView
        myUserId={myUserId}
        onCreateEvent={() => {
          setHint(null);
          createSheetRef.current?.present();
        }}
        onMapLongPress={handleMapLongPress}
      />
      <CreateEventSheet ref={createSheetRef} userId={myUserId} hint={hint} />
    </View>
  );
}
