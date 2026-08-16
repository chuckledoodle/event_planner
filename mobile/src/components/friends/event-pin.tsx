// Pin visuals rendered inside a react-native-maps Marker.
// Two flavors, matching the web:
//   - Category pin: colored bubble with a category icon (Music, Food, etc.)
//   - Friend cluster: 1-3 avatars stacked, with a "+N" overflow badge.
// Both can render a small RSVP badge indicating my own going/interested status.

import { Bookmark, Check } from 'lucide-react-native';
import { Image, Text, View } from 'react-native';

import { getCategoryMeta, type EventCategory } from '@/lib/event-categories';
import { STATUS_COLORS } from '@/lib/status-colors';

export type PinFriend = {
  id: string;
  name: string;
  photoUrl: string | null;
  status: 'going' | 'interested';
  closeness: number;
};

export type UserInterest = 'going' | 'interested' | null;

const SINGLE_SIZE = 34;
const MAX_STACK = 3;
const AVATAR_SIZE = 28;
const AVATAR_OVERLAP = 12;

function RsvpBadge({ status }: { status: UserInterest }) {
  if (!status) return null;
  const bg = status === 'going' ? STATUS_COLORS.going : STATUS_COLORS.interested;
  return (
    <View
      style={{
        position: 'absolute',
        top: -4,
        right: -4,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: '#080D16',
      }}>
      {status === 'going'
        ? <Check size={10} color="#fff" strokeWidth={4} />
        : <Bookmark size={9} color="#fff" strokeWidth={2.5} fill="#fff" />}
    </View>
  );
}

export function CategoryPin({
  category,
  userInterest = null,
  highlighted = false,
}: {
  category: EventCategory;
  userInterest?: UserInterest;
  highlighted?: boolean;
}) {
  const meta = getCategoryMeta(category);
  const Icon = meta.icon;
  return (
    <View
      style={{
        width: SINGLE_SIZE,
        height: SINGLE_SIZE,
        borderRadius: SINGLE_SIZE / 2,
        backgroundColor: meta.color,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: highlighted ? '#F2F2F5' : '#080D16',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.35,
        shadowRadius: 2,
      }}>
      <Icon size={16} color="#fff" strokeWidth={2.5} />
      <RsvpBadge status={userInterest} />
    </View>
  );
}

function Avatar({ f, size, ringColor }: { f: PinFriend; size: number; ringColor: string }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: ringColor,
        backgroundColor: '#0F1523',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {f.photoUrl ? (
        <Image source={{ uri: f.photoUrl }} style={{ width: size, height: size }} />
      ) : (
        <Text style={{ color: '#8E8E98', fontSize: size * 0.4, fontWeight: '600' }}>
          {f.name.charAt(0).toUpperCase()}
        </Text>
      )}
    </View>
  );
}

/**
 * `friends` is already sorted (closest first).
 *   1 friend → single ringed avatar
 *   2-3     → overlapping cluster
 *   4+      → 3 avatars + "+N" badge
 */
export function FriendPin({
  friends,
  userInterest = null,
  highlighted = false,
}: {
  friends: PinFriend[];
  userInterest?: UserInterest;
  highlighted?: boolean;
}) {
  if (friends.length === 0) return null;

  const highlightRing = highlighted ? '#F2F2F5' : '#080D16';

  if (friends.length === 1) {
    const f = friends[0];
    const ring = f.status === 'going' ? STATUS_COLORS.going : STATUS_COLORS.interested;
    return (
      <View style={{ padding: 2 }}>
        <View style={{ borderRadius: SINGLE_SIZE, borderWidth: 2, borderColor: highlightRing, padding: 0 }}>
          <Avatar f={f} size={SINGLE_SIZE - 4} ringColor={ring} />
        </View>
        <RsvpBadge status={userInterest} />
      </View>
    );
  }

  const visible = friends.slice(0, MAX_STACK);
  const extra = friends.length - visible.length;
  const width = AVATAR_SIZE + (visible.length - 1) * (AVATAR_SIZE - AVATAR_OVERLAP) + (extra > 0 ? 18 : 0);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: AVATAR_SIZE + 4, width: width + 4, paddingHorizontal: 2 }}>
      {visible.map((f, i) => {
        const ring = f.status === 'going' ? STATUS_COLORS.going : STATUS_COLORS.interested;
        return (
          <View
            key={f.id}
            style={{
              marginLeft: i === 0 ? 0 : -AVATAR_OVERLAP,
              zIndex: MAX_STACK - i,
              borderRadius: AVATAR_SIZE,
              borderWidth: 1.5,
              borderColor: highlightRing,
            }}>
            <Avatar f={f} size={AVATAR_SIZE - 3} ringColor={ring} />
          </View>
        );
      })}
      {extra > 0 ? (
        <View
          style={{
            marginLeft: -6,
            paddingHorizontal: 5,
            height: 18,
            borderRadius: 9,
            backgroundColor: '#0F1523',
            borderWidth: 1,
            borderColor: '#3B7DD8',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{ color: '#F2F2F5', fontSize: 10, fontWeight: '700' }}>+{extra}</Text>
        </View>
      ) : null}
      <RsvpBadge status={userInterest} />
    </View>
  );
}
