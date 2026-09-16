// Profile screen: three tabs (Friends / Chart / Settings) via a segmented
// control at the top. Each panel manages its own data + refresh. Kept as
// three separate files so each stays focused.

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AtlasBackground from '@/components/atlas-background';
import ChartPanel from '@/components/profile/chart-panel';
import FriendsPanel from '@/components/profile/friends-panel';
import SettingsPanel from '@/components/profile/settings-panel';

type Tab = 'friends' | 'chart' | 'settings';

const TABS: { key: Tab; label: string }[] = [
  { key: 'friends', label: 'Friends' },
  { key: 'chart', label: 'Chart' },
  { key: 'settings', label: 'Settings' },
];

function isTab(v: unknown): v is Tab {
  return v === 'friends' || v === 'chart' || v === 'settings';
}

export default function ProfileScreen() {
  // `?tab=settings` lets deep links (invite phone step, verify nudge) land on
  // a specific panel; the segmented control still owns the state after that.
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(isTab(initialTab) ? initialTab : 'friends');
  // Re-apply when the param changes (a second deep link), during render
  // rather than in an effect so the old panel never paints first.
  const [seenParam, setSeenParam] = useState(initialTab);
  if (initialTab !== seenParam) {
    setSeenParam(initialTab);
    if (isTab(initialTab)) setTab(initialTab);
  }

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <AtlasBackground />
      <View className="flex-row gap-1 border-b border-white/10 px-6 pb-3 pt-2">
        {TABS.map((t) => {
          const selected = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              className={`flex-1 items-center rounded-lg px-3 py-2 ${
                selected ? 'bg-white/8' : ''
              }`}>
              <Text
                className={`text-sm font-semibold ${
                  selected ? 'text-[#F2F2F5]' : 'text-[#52525C]'
                }`}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'friends' ? <FriendsPanel onOpenSettings={() => setTab('settings')} /> : null}
      {tab === 'chart' ? <ChartPanel /> : null}
      {tab === 'settings' ? <SettingsPanel /> : null}
    </SafeAreaView>
  );
}
