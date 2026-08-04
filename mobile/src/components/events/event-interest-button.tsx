// Interested/Going toggle. Shared by My Plans, Event Detail, and (later) Explore.
//
// Optimistic UI: the button flips visually the instant it's tapped, then the
// DB write happens in the background and onChange refreshes upstream data
// once complete. Rolls back the visual state if the write fails.

import { Bookmark, Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';

type Status = 'going' | 'interested' | null;

type Props = {
  eventId: string;
  userId: string;
  userInterest: Status;
  onChange?: () => void | Promise<void>;
  disabled?: boolean;
};

export default function EventInterestButton({
  eventId,
  userId,
  userInterest,
  onChange,
  disabled,
}: Props) {
  // Local override lets the UI reflect the target state before the DB write
  // resolves. Cleared once upstream data has caught up.
  const [override, setOverride] = useState<Status | undefined>(undefined);
  const displayed = override !== undefined ? override : userInterest;

  // When the parent's userInterest catches up to our optimistic value, clear
  // the override so we resume tracking the source of truth.
  useEffect(() => {
    if (override !== undefined && userInterest === override) {
      setOverride(undefined);
    }
  }, [userInterest, override]);

  function toggle(status: 'going' | 'interested') {
    if (disabled) return;
    const target: Status = displayed === status ? null : status;
    setOverride(target);

    const write = target === null
      ? supabase.from('event_interests').delete().eq('user_id', userId).eq('event_id', eventId)
      : supabase.from('event_interests').upsert(
          { user_id: userId, event_id: eventId, status: target },
          { onConflict: 'user_id,event_id' }
        );

    void write.then(async ({ error }) => {
      if (error) {
        setOverride(undefined);
        return;
      }
      await onChange?.();
    });
  }

  return (
    <View className="flex-row gap-2">
      <Pressable
        onPress={() => toggle('interested')}
        disabled={disabled}
        className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 disabled:opacity-40 ${
          displayed === 'interested'
            ? 'border border-[#3B7DD8]/30 bg-[#3B7DD8]/15'
            : 'border border-white/10 bg-white/5'
        }`}>
        <Bookmark
          size={14}
          color={displayed === 'interested' ? '#3B7DD8' : '#8E8E98'}
          fill={displayed === 'interested' ? '#3B7DD8' : 'transparent'}
        />
        <Text
          className={`text-xs font-semibold ${
            displayed === 'interested' ? 'text-[#3B7DD8]' : 'text-[#8E8E98]'
          }`}>
          Interested
        </Text>
      </Pressable>
      <Pressable
        onPress={() => toggle('going')}
        disabled={disabled}
        className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 disabled:opacity-40 ${
          displayed === 'going'
            ? 'border border-emerald-500 bg-emerald-600'
            : 'border border-white/10 bg-white/5'
        }`}>
        <Check size={14} color={displayed === 'going' ? '#fff' : '#8E8E98'} strokeWidth={2.5} />
        <Text
          className={`text-xs font-semibold ${
            displayed === 'going' ? 'text-white' : 'text-[#8E8E98]'
          }`}>
          Going
        </Text>
      </Pressable>
    </View>
  );
}
