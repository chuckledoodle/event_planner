// Settings row for Discover Date: label + ⓘ (explainer) + Switch, with a
// one-line status while the mode is gated. Owns the two modals so
// settings-panel only renders this row.
//
// Switch semantics: no profile → on opens the opt-in sheet (toggle stays
// off until it finishes); profile → on/off pauses or resumes in place.

import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import DatingExplainerSheet from '@/components/dating/dating-explainer-sheet';
import DatingOptInSheet from '@/components/dating/dating-opt-in-sheet';
import { setDatingEnabled, useDatingProfile } from '@/lib/dating-profile';
import { DISCOVER_DATE_LIVE } from '@/lib/features';

type Props = { userId: string };

export default function DatingModeToggle({ userId }: Props) {
  const profile = useDatingProfile(userId);
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [optInOpen, setOptInOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enabled = profile?.enabled === true;

  async function onToggle(next: boolean) {
    setError(null);
    if (!profile) {
      if (next) setOptInOpen(true);
      return;
    }
    const res = await setDatingEnabled(userId, next);
    if (!res.ok) setError(res.msg);
  }

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-2 pr-3">
          <Text className="text-sm font-medium text-[#F2F2F5]">Discover Date mode</Text>
          <Pressable
            onPress={() => setExplainerOpen(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="About Discover Date"
            className="h-4 w-4 items-center justify-center rounded-full border border-white/20">
            <Text style={{ fontSize: 10, fontWeight: '700', color: '#8E8E98', lineHeight: 12 }}>i</Text>
          </Pressable>
        </View>
        <Switch value={enabled} onValueChange={onToggle} disabled={profile === undefined} />
      </View>
      {enabled && !DISCOVER_DATE_LIVE ? (
        <Text className="mt-2 text-xs leading-relaxed text-[#8E8E98]">
          Going live soon. We&apos;ll let you know when Discover Date opens.
        </Text>
      ) : null}
      {error ? <Text className="mt-1.5 text-xs text-red-400">{error}</Text> : null}

      <DatingExplainerSheet
        visible={explainerOpen}
        onClose={() => setExplainerOpen(false)}
        userId={userId}
        hasProfile={!!profile}
      />
      <DatingOptInSheet
        visible={optInOpen}
        onClose={() => setOptInOpen(false)}
        onSaved={() => setOptInOpen(false)}
        userId={userId}
        initial={profile ?? null}
      />
    </View>
  );
}
