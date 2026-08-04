// Modal-based bottom sheet triggered on marker tap. Shows event details, RSVP
// toggle, and going/interested friend lists. Native Modal keeps the dep surface
// small; can swap to @gorhom/bottom-sheet later if we want spring animations.

import { Bookmark, Check, X } from 'lucide-react-native';
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

import type { PinFriend } from './event-pin';

import { supabase } from '@/lib/supabase';

export type PopupEvent = {
  eventId: string;
  title: string;
  venueName: string | null;
  date: string;
  externalUrl: string | null;
  friends: PinFriend[];
};

type Props = {
  event: PopupEvent | null;
  myUserId: string;
  userInterest: 'going' | 'interested' | null;
  onClose: () => void;
  onInterestChange: () => void;
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function FriendMini({ f }: { f: PinFriend }) {
  return (
    <View className="mr-2 flex-row items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-2.5">
      <View className="h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-[#0F1523]">
        {f.photoUrl ? (
          <Image source={{ uri: f.photoUrl }} style={{ width: 24, height: 24 }} />
        ) : (
          <Text className="text-[10px] font-semibold text-[#8E8E98]">{f.name.charAt(0).toUpperCase()}</Text>
        )}
      </View>
      <Text className="text-xs text-[#F2F2F5]">{f.name}</Text>
    </View>
  );
}

export default function EventPopupSheet({
  event,
  myUserId,
  userInterest,
  onClose,
  onInterestChange,
}: Props) {
  async function toggle(status: 'going' | 'interested') {
    if (!event) return;
    if (userInterest === status) {
      await supabase.from('event_interests').delete().eq('user_id', myUserId).eq('event_id', event.eventId);
    } else {
      await supabase
        .from('event_interests')
        .upsert(
          { user_id: myUserId, event_id: event.eventId, status },
          { onConflict: 'user_id,event_id' }
        );
    }
    onInterestChange();
  }

  const going = event?.friends.filter((f) => f.status === 'going') ?? [];
  const interested = event?.friends.filter((f) => f.status === 'interested') ?? [];

  return (
    <Modal
      visible={event !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 justify-end bg-black/50">
        <Pressable onPress={(e) => e.stopPropagation()}>
          <View className="rounded-t-3xl border-t border-white/10 bg-[#080D16] pb-8 pt-4">
            <View className="mb-3 items-center">
              <View className="h-1 w-10 rounded-full bg-white/20" />
            </View>

            {event ? (
              <ScrollView className="max-h-[70vh]" contentContainerClassName="px-6">
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-3">
                    <Text className="text-lg font-semibold text-[#F2F2F5]">{event.title}</Text>
                    <Text className="mt-1 text-xs text-[#8E8E98]">
                      {formatDate(event.date)} · {event.venueName ?? 'Location TBA'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={onClose}
                    hitSlop={12}
                    className="h-8 w-8 items-center justify-center rounded-full bg-white/5">
                    <X size={16} color="#8E8E98" />
                  </Pressable>
                </View>

                <View className="mt-4 flex-row gap-2">
                  <Pressable
                    onPress={() => toggle('interested')}
                    className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 ${
                      userInterest === 'interested'
                        ? 'border border-[#3B7DD8]/30 bg-[#3B7DD8]/15'
                        : 'border border-white/10 bg-white/5'
                    }`}>
                    <Bookmark
                      size={14}
                      color={userInterest === 'interested' ? '#3B7DD8' : '#8E8E98'}
                      fill={userInterest === 'interested' ? '#3B7DD8' : 'transparent'}
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        userInterest === 'interested' ? 'text-[#3B7DD8]' : 'text-[#8E8E98]'
                      }`}>
                      Interested
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => toggle('going')}
                    className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 ${
                      userInterest === 'going'
                        ? 'border border-emerald-500 bg-emerald-600'
                        : 'border border-white/10 bg-white/5'
                    }`}>
                    <Check
                      size={14}
                      color={userInterest === 'going' ? '#fff' : '#8E8E98'}
                      strokeWidth={2.5}
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        userInterest === 'going' ? 'text-white' : 'text-[#8E8E98]'
                      }`}>
                      Going
                    </Text>
                  </Pressable>
                </View>

                {event.externalUrl ? (
                  <Pressable
                    onPress={() => Linking.openURL(event.externalUrl!)}
                    className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                    <Text className="text-xs text-[#8E8E98]">
                      View on source site <Text className="text-[#F2F2F5]">↗</Text>
                    </Text>
                  </Pressable>
                ) : null}

                {going.length > 0 ? (
                  <View className="mt-5">
                    <View className="mb-2 flex-row items-center gap-2">
                      <View className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      <Text className="text-xs font-semibold uppercase tracking-wider text-[#8E8E98]">
                        Going ({going.length})
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap">
                      {going.map((f) => <FriendMini key={f.id} f={f} />)}
                    </View>
                  </View>
                ) : null}

                {interested.length > 0 ? (
                  <View className="mt-4">
                    <View className="mb-2 flex-row items-center gap-2">
                      <View className="h-1.5 w-1.5 rounded-full bg-[#3B7DD8]" />
                      <Text className="text-xs font-semibold uppercase tracking-wider text-[#8E8E98]">
                        Interested ({interested.length})
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap">
                      {interested.map((f) => <FriendMini key={f.id} f={f} />)}
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
