import { Pressable, Text, View } from 'react-native';

import FriendRow from './friend-row';
import { useFriendSheet } from './friend-sheet-context';

export type Friend = {
  id: string;
  name: string;
  profile_photo_url: string | null;
};

type Props = {
  friends: Friend[];
};

export default function FriendsList({ friends }: Props) {
  const { openFriend } = useFriendSheet();

  if (friends.length === 0) {
    return (
      <Text className="py-6 text-center text-sm text-[#52525C]">
        No friends yet — find people from your contacts or share your profile.
      </Text>
    );
  }

  return (
    <View className="gap-2">
      {friends.map((friend) => (
        <Pressable
          key={friend.id}
          onPress={() => openFriend(friend.id, { name: friend.name, profilePhotoUrl: friend.profile_photo_url })}
          className="rounded-xl border border-white/10 bg-[#0F1523] px-4 py-3 active:bg-white/5">
          <FriendRow
            name={friend.name}
            profilePhotoUrl={friend.profile_photo_url}
          />
        </Pressable>
      ))}
    </View>
  );
}
