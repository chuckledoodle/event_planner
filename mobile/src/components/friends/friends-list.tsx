import { Text, View } from 'react-native';

import FriendRow from './friend-row';

export type Friend = {
  id: string;
  name: string;
  email: string;
  profile_photo_url: string | null;
};

type Props = {
  friends: Friend[];
};

export default function FriendsList({ friends }: Props) {
  if (friends.length === 0) {
    return (
      <Text className="py-6 text-center text-sm text-[#52525C]">
        No friends yet — search by email or share your invite link.
      </Text>
    );
  }

  return (
    <View className="gap-2">
      {friends.map((friend) => (
        <View
          key={friend.id}
          className="rounded-xl border border-white/10 bg-[#0F1523] px-4 py-3">
          <FriendRow
            name={friend.name}
            email={friend.email}
            profilePhotoUrl={friend.profile_photo_url}
          />
        </View>
      ))}
    </View>
  );
}
