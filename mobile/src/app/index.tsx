import { useEffect, useState } from 'react'
import { Platform, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { supabase } from '@/lib/supabase'

// Phase 2 hello-world: proves NativeWind + Supabase client boot correctly
// on iOS / Android / web from the same file. Will be replaced by real auth
// flow in Phase 3.
export default function HomeScreen() {
  const [status, setStatus] = useState<'loading' | 'no-session' | 'signed-in' | 'error'>('loading')
  const [detail, setDetail] = useState<string>('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setStatus('error')
        setDetail(error.message)
      } else if (data.session) {
        setStatus('signed-in')
        setDetail(data.session.user.email ?? data.session.user.id)
      } else {
        setStatus('no-session')
      }
    })
  }, [])

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-5xl font-bold tracking-widest text-[#F2F2F5]">ATLAS</Text>
        <Text className="mt-3 text-sm text-[#8E8E98]">
          The city, with your people.
        </Text>

        <View className="mt-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1523] p-5">
          <Text className="text-xs uppercase tracking-wider text-[#52525C]">Platform</Text>
          <Text className="mt-1 text-base text-[#F2F2F5]">{Platform.OS}</Text>

          <Text className="mt-4 text-xs uppercase tracking-wider text-[#52525C]">Supabase session</Text>
          <Text className="mt-1 text-base text-[#F2F2F5]">
            {status === 'loading' && '…'}
            {status === 'no-session' && 'no session'}
            {status === 'signed-in' && `signed in as ${detail}`}
            {status === 'error' && `error: ${detail}`}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  )
}
