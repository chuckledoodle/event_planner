import { Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useSession } from '@/lib/auth'

// Placeholder home. Real content (a personalized landing? My Plans preview?)
// lands in a later Phase 3 chunk.
export default function HomeScreen() {
  const { profile } = useSession()

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-5xl font-bold tracking-widest text-[#F2F2F5]">ATLAS</Text>
        <Text className="mt-3 text-sm text-[#8E8E98]">
          Hi{profile?.name ? `, ${profile.name}` : ''}.
        </Text>
      </View>
    </SafeAreaView>
  )
}
