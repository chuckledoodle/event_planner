import { Image } from 'expo-image';
import { Text, View } from 'react-native';

type Props = {
  name: string;
  profilePhotoUrl: string | null;
};

// Shared row layout: circular avatar (or initial) + name. Never email: it's
// not customer-facing (Apple relay addresses looked like garbage under names).
// Used by friends list, pending requests, contact matches, and event-detail attendees.
export default function FriendRow({ name, profilePhotoUrl }: Props) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#0F1523]">
        {profilePhotoUrl ? (
          <Image source={{ uri: profilePhotoUrl }} style={{ width: 36, height: 36 }} contentFit="cover" />
        ) : (
          <Text className="text-sm font-semibold text-[#8E8E98]">{name.charAt(0).toUpperCase()}</Text>
        )}
      </View>
      <View className="flex-1">
        <Text className="text-sm font-medium text-[#F2F2F5]" numberOfLines={1}>
          {name}
        </Text>
      </View>
    </View>
  );
}
