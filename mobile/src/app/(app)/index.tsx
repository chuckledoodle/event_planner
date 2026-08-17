// Home = Friends activity map. Edge-to-edge (extends behind status bar,
// Google Maps style). Long-pressing the map drops a pin and opens the
// create-event sheet with the exact coords + auto-resolved neighborhood.
// The bottom-right FAB opens the sheet cold (no location hint), so users
// have two ways in: precise pin drop (long-press) or generic create (FAB).
// Friends management lives in the Profile tab.

import { View } from 'react-native';

import { useCreateEventSheet } from '@/components/explore/create-event-sheet-context';
import FriendsActivityView from '@/components/friends/friends-activity-view';
import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function FriendsScreen() {
  const { session } = useSession();
  const myUserId = session?.user.id;
  const { openCreate } = useCreateEventSheet();

  async function handleMapLongPress(coord: { latitude: number; longitude: number }) {
    // Reverse-geocode via the geocode Edge Function's short-circuit path:
    // when lat/lng are passed it only does the polygon lookup, no Mapbox.
    const { data, error } = await supabase.functions.invoke('geocode', {
      body: { latitude: coord.latitude, longitude: coord.longitude },
    });
    const nb = !error && data && typeof (data as { neighborhood?: unknown }).neighborhood === 'string'
      ? (data as { neighborhood: string }).neighborhood
      : null;
    openCreate({ latitude: coord.latitude, longitude: coord.longitude, neighborhood: nb });
  }

  if (!myUserId) return null;

  return (
    <View className="flex-1 bg-[#080D16]">
      <FriendsActivityView
        myUserId={myUserId}
        onCreateEvent={() => openCreate()}
        onMapLongPress={handleMapLongPress}
      />
    </View>
  );
}
