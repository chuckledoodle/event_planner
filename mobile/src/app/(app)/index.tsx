// Home = Friends activity map. Edge-to-edge (extends behind status bar,
// Google Maps style). Friends management lives in the Profile tab.

import { View } from 'react-native';

import FriendsActivityView from '@/components/friends/friends-activity-view';
import { useSession } from '@/lib/auth';

export default function FriendsScreen() {
  const { session } = useSession();
  const myUserId = session?.user.id;

  if (!myUserId) return null;

  return (
    <View className="flex-1 bg-[#080D16]">
      <FriendsActivityView myUserId={myUserId} />
    </View>
  );
}
