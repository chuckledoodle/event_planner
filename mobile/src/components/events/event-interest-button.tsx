// Interested/Going toggle. Shared by My Plans, Event Detail, Explore card,
// and the map's event sheet.
//
// Optimistic UI: the button flips visually the instant it's tapped, then the
// DB write happens in the background and onChange refreshes upstream data
// once complete. Rolls back the visual state if the write fails.
//
// Variants:
//   - 'default': two full-width labeled buttons (Interested / Going)
//   - 'icons':   two stacked circular icon-only buttons — for tight card slots

import { Bookmark, Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import OneTimeHint from '@/components/ui/one-time-hint';
import { useOneTimeHint } from '@/hooks/use-one-time-hint';
import { supabase } from '@/lib/supabase';

type Status = 'going' | 'interested' | null;

type Props = {
  eventId: string;
  userId: string;
  userInterest: Status;
  // Receives the status just written so a parent can patch its own state
  // instead of refetching. Existing zero-arg callers are unaffected.
  onChange?: (status: Status) => void | Promise<void>;
  disabled?: boolean;
  variant?: 'default' | 'icons';
  // Only relevant for variant='icons'. When true, buttons flow horizontally
  // instead of stacking. Useful for compact card layouts.
  horizontal?: boolean;
  // When true, only the Interested affordance is rendered. Used for ticketed
  // sources where "Going" would be misleading without a purchased ticket.
  hideGoing?: boolean;
};

export default function EventInterestButton({
  eventId,
  userId,
  userInterest,
  onChange,
  disabled,
  variant = 'default',
  horizontal = false,
  hideGoing = false,
}: Props) {
  // Local override lets the UI reflect the target state before the DB write
  // resolves. Cleared once upstream data has caught up.
  const [override, setOverride] = useState<Status | undefined>(undefined);
  const displayed = override !== undefined ? override : userInterest;
  // First time a user meets a ticketed/signup event, say why Going is
  // missing. Full-width variant only; the icon variant has no room.
  const goingHint = useOneTimeHint('going_hidden', hideGoing && variant === 'default' ? userId : undefined);

  // Cleared during render, not in an effect: the condition is false again
  // right after the set, so this settles in one re-render with no
  // intermediate paint. Same displayed value either way.
  if (override !== undefined && userInterest === override) {
    setOverride(undefined);
  }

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
      await onChange?.(target);
    });
  }

  if (variant === 'icons') {
    // Two 36px circular buttons — no text. For card slots where a full
    // labeled button would be squeezed into a "long and thin" strip.
    // horizontal=true lays them side-by-side; default is stacked.
    return (
      <View className={horizontal ? 'flex-row gap-1.5' : 'gap-1.5'}>
        <Pressable
          onPress={() => toggle('interested')}
          disabled={disabled}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Interested"
          accessibilityState={{ selected: displayed === 'interested' }}
          className={`h-9 w-9 items-center justify-center rounded-full disabled:opacity-40 ${
            displayed === 'interested'
              ? 'border border-[#3B7DD8]/40 bg-[#3B7DD8]/15'
              : 'border border-white/10 bg-white/5'
          }`}>
          <Bookmark
            size={16}
            color={displayed === 'interested' ? '#3B7DD8' : '#8E8E98'}
            fill={displayed === 'interested' ? '#3B7DD8' : 'transparent'}
          />
        </Pressable>
        {!hideGoing && (
          <Pressable
            onPress={() => toggle('going')}
            disabled={disabled}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Going"
            accessibilityState={{ selected: displayed === 'going' }}
            className={`h-9 w-9 items-center justify-center rounded-full disabled:opacity-40 ${
              displayed === 'going'
                ? 'border border-emerald-500 bg-emerald-600'
                : 'border border-white/10 bg-white/5'
            }`}>
            <Check
              size={16}
              color={displayed === 'going' ? '#fff' : '#8E8E98'}
              strokeWidth={2.5}
            />
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View className="gap-2">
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
      {!hideGoing && (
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
      )}
    </View>
    {hideGoing && goingHint.visible ? (
      <OneTimeHint
        text="This one needs a ticket or signup, so it starts as Interested. Once you're in, mark yourself going by clicking the button below."
        onDismiss={goingHint.dismiss}
      />
    ) : null}
    </View>
  );
}
