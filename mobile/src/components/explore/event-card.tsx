// Mobile-native event card. Tapping the card opens the global event sheet
// with hint data so the sheet paints instantly. Layout mirrors
// event-card-mobile.tsx on web (row layout: cover/gradient left, meta right,
// RSVP icons far right).

import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import EventInterestButton from '@/components/events/event-interest-button';
import { useEventSheet } from '@/components/events/event-sheet-context';

import { classifyEvent, getCategoryMeta, type EventCategory } from '@/lib/event-categories';
import { eventVenueLabel } from '@/lib/event-location';
import { isTicketed } from '@/lib/sources';

export type FriendAttendee = {
  id: string;
  name: string;
  photoUrl: string | null;
  status: 'going' | 'interested';
};

export type CardEvent = {
  id: string;
  title: string;
  date: string;
  venue_name: string | null;
  street_address: string | null;
  neighborhood: string | null;
  external_url: string | null;
  cover_image_url: string | null;
  source: string;
  admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
  category?: EventCategory | null;
};

type SeriesSummary = { id: string; name: string; cadence: string | null };

type Props = {
  event: CardEvent;
  userId: string;
  userInterest: 'going' | 'interested' | null;
  creator?: { id: string; name: string; photoUrl: string | null } | null;
  friendActivity?: FriendAttendee[];
  series?: SeriesSummary | null;
  /** Number of other date instances of this same (title + venue) hidden by
   *  dedup. If > 0, card shows a small "+ N more dates" line. */
  moreDatesCount?: number;
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

function MiniAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  if (photoUrl) {
    return (
      <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#0F1523', overflow: 'hidden' }}>
        <Image source={{ uri: photoUrl }} style={{ width: 14, height: 14 }} />
      </View>
    );
  }
  return (
    <View
      style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#0F1523' }}
      className="items-center justify-center bg-[#3B7DD8]/20">
      <Text className="text-[8px] font-bold text-[#3B7DD8]">{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export default function EventCard({
  event,
  userId,
  userInterest,
  creator,
  friendActivity = [],
  series,
  moreDatesCount = 0,
}: Props) {
  const { openEvent, bumpRefresh } = useEventSheet();

  const goingCount = friendActivity.filter((f) => f.status === 'going').length;
  const friendLabel = friendActivity.length === 1
    ? `${friendActivity[0].name.split(' ')[0]} is ${friendActivity[0].status}`
    : goingCount > 0
      ? `${goingCount} friend${goingCount > 1 ? 's' : ''} going`
      : `${friendActivity.length} friend${friendActivity.length > 1 ? 's' : ''} interested`;

  const category = event.category ?? classifyEvent({ title: event.title, venueName: event.venue_name, source: event.source });
  const categoryMeta = getCategoryMeta(category);
  const CategoryIcon = categoryMeta.icon;

  const hint = {
    title: event.title,
    date: event.date,
    venueName: event.venue_name,
    externalUrl: event.external_url,
    source: event.source,
    admissionType: event.admission_type,
    myInterest: userInterest,
    friends: friendActivity.map((f) => ({
      id: f.id,
      name: f.name,
      photoUrl: f.photoUrl,
      status: f.status,
      closeness: 0,
    })),
  };

  return (
    <Pressable
      onPress={() => openEvent(event.id, hint)}
      className="flex-row items-center gap-3 rounded-2xl border border-white/8 bg-[#0F1523] p-2.5 active:bg-white/[0.03]">
      {event.cover_image_url ? (
        <View className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-white/5">
          <Image
            source={{ uri: event.cover_image_url }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        </View>
      ) : (
        <View
          style={{ backgroundColor: categoryMeta.color }}
          className="h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl">
          <CategoryIcon size={26} strokeWidth={1.5} color="rgba(255,255,255,0.9)" />
        </View>
      )}

      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-[10px] font-medium uppercase tracking-wide text-[#52525C]">
          {formatDate(event.date)}
        </Text>
        <Text numberOfLines={2} className="text-sm font-semibold leading-snug text-[#F2F2F5]">
          {event.title}
        </Text>
        <Text numberOfLines={1} className="text-[11px] text-[#8E8E98]">
          {event.neighborhood && event.venue_name
            ? `${event.neighborhood} · ${event.venue_name}`
            : eventVenueLabel(event)}
        </Text>
        {series ? (
          <Text numberOfLines={1} className="text-[10px] font-semibold leading-none text-[#3B7DD8]">
            {series.name} · {series.cadence ?? 'ad-hoc'}
          </Text>
        ) : null}
        {moreDatesCount > 0 ? (
          <Text numberOfLines={1} className="text-[10px] font-medium text-[#8E8E98]">
            ↻ Repeats · +{moreDatesCount} more date{moreDatesCount === 1 ? '' : 's'}
          </Text>
        ) : null}
        {friendActivity.length > 0 ? (
          <View className="mt-0.5 flex-row items-center gap-1.5">
            <View className="flex-row">
              {friendActivity.slice(0, 3).map((f, i) => (
                <View key={f.id} style={{ marginLeft: i === 0 ? 0 : -6 }}>
                  <MiniAvatar name={f.name} photoUrl={f.photoUrl} />
                </View>
              ))}
            </View>
            <Text numberOfLines={1} className="text-[11px] font-medium text-emerald-400">
              {friendLabel}
            </Text>
          </View>
        ) : null}
        {creator ? (
          <Text numberOfLines={1} className="text-[10px] text-[#52525C]">
            by {creator.name}
          </Text>
        ) : null}
      </View>

      <View className="shrink-0 items-center justify-center">
        <EventInterestButton
          eventId={event.id}
          userId={userId}
          userInterest={userInterest}
          onChange={bumpRefresh}
          variant="icons"
          hideGoing={isTicketed(event.admission_type)}
        />
      </View>
    </Pressable>
  );
}
