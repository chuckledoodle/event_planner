// Friends tab landing = activity map. The list/management screen lives at
// /friends-list; a "Manage" button in the header opens it.

import { useRouter } from 'expo-router';
import { Settings } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FriendsActivityView from '@/components/friends/friends-activity-view';
import { useSession } from '@/lib/auth';

export default function FriendsScreen() {
  const { session } = useSession();
  const router = useRouter();
  const myUserId = session?.user.id;

  if (!myUserId) return null;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]" edges={['top']}>
      <View className="flex-row items-center justify-between px-6 pb-3 pt-2">
        <Text className="text-xl font-bold text-[#F2F2F5]">Friends</Text>
        <Pressable
          onPress={() => router.push('/friends-list')}
          hitSlop={10}
          className="flex-row items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
          <Settings size={13} color="#8E8E98" />
          <Text className="text-xs font-medium text-[#8E8E98]">Manage</Text>
        </Pressable>
      </View>

      <FriendsActivityView myUserId={myUserId} onManageFriends={() => router.push('/friends-list')} />
    </SafeAreaView>
  );
}
