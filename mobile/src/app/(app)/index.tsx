import { Platform, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useSession } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

// Post-auth home screen. Real content lands in later Phase 3 chunks; this is
// enough to verify the auth round-trip end-to-end.
export default function HomeScreen() {
  const { session } = useSession()

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-5xl font-bold tracking-widest text-[#F2F2F5]">ATLAS</Text>
        <Text className="mt-3 text-sm text-[#8E8E98]">The city, with your people.</Text>

        <View className="mt-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1523] p-5">
          <Text className="text-xs uppercase tracking-wider text-[#52525C]">Platform</Text>
          <Text className="mt-1 text-base text-[#F2F2F5]">{Platform.OS}</Text>

          <Text className="mt-4 text-xs uppercase tracking-wider text-[#52525C]">Signed in as</Text>
          <Text className="mt-1 text-base text-[#F2F2F5]">
            {session?.user.email ?? session?.user.id ?? '—'}
          </Text>
        </View>

        <Pressable
          onPress={() => supabase.auth.signOut()}
          className="mt-8 rounded-xl border border-white/10 bg-white/5 px-6 py-3 active:opacity-70"
        >
          <Text className="text-sm text-[#F2F2F5]">Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  )
}
