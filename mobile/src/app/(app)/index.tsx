// Home = Friends activity map. Edge-to-edge (extends behind status bar,
// Google Maps style). Floating chrome (pin-mode toggle, time slider,
// create-event FAB) lives inside FriendsActivityView and respects safe-area
// insets. Friends management lives in the Profile tab.

import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef } from 'react';
import { View } from 'react-native';

import CreateEventSheet from '@/components/explore/create-event-sheet';
import FriendsActivityView from '@/components/friends/friends-activity-view';
import { useSession } from '@/lib/auth';

export default function FriendsScreen() {
  const { session } = useSession();
  const myUserId = session?.user.id;
  const createSheetRef = useRef<BottomSheetModal>(null);

  if (!myUserId) return null;

  return (
    <View className="flex-1 bg-[#080D16]">
      <FriendsActivityView
        myUserId={myUserId}
        onCreateEvent={() => createSheetRef.current?.present()}
      />
      <CreateEventSheet ref={createSheetRef} userId={myUserId} />
    </View>
  );
}
