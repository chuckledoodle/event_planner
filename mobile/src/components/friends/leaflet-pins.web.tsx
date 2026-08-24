// Leaflet divIcon builders for the web map. Web-only (imported solely from
// event-pin-map.web.tsx) so react-dom/server + leaflet never enter the native
// bundle. Ported from the Next.js app's event-pin.tsx.
//
// getCategoryMeta() returns lucide-react-native icons (for the native map), so
// here we keep a parallel category -> lucide-react (DOM) icon map to render
// clean SVG markup for the divIcon HTML.

import L from 'leaflet';
import {
  BookOpen, Bookmark, Check, Drama, Film, HeartHandshake, Laugh, Martini,
  Music, Palette, Sparkles, Store, Trees, Trophy, Users, type LucideIcon,
} from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

import { getCategoryMeta, type EventCategory } from '@/lib/event-categories';

export type PinFriend = {
  id: string;
  name: string;
  photoUrl: string | null;
  status: 'going' | 'interested';
  closeness: number;
};

export type UserInterest = 'going' | 'interested' | null;

const SINGLE_SIZE: L.PointExpression = [34, 34];
const CLUSTER_SIZE: L.PointExpression = [64, 34];
const MAX_STACK = 3;

// Parallel to CATEGORIES in lib/event-categories.ts, but with DOM icons.
const DOM_ICONS: Record<EventCategory, LucideIcon> = {
  music: Music,
  nightlife: Martini,
  comedy: Laugh,
  theater: Drama,
  film: Film,
  art: Palette,
  sports: Trophy,
  wellness: Sparkles,
  talk: BookOpen,
  community: Users,
  volunteer: HeartHandshake,
  outdoors: Trees,
  market: Store,
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (m) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]!,
  );
}

function avatarInnerHtml(friend: PinFriend): string {
  return friend.photoUrl
    ? `<img src="${escapeHtml(friend.photoUrl)}" alt="${escapeHtml(friend.name)}" />`
    : `<span>${escapeHtml(friend.name.charAt(0).toUpperCase())}</span>`;
}

function rsvpBadgeHtml(status: UserInterest): string {
  if (!status) return '';
  const icon = status === 'going'
    ? renderToStaticMarkup(<Check size={13} color="#fff" strokeWidth={4} />)
    : renderToStaticMarkup(<Bookmark size={12} color="#fff" strokeWidth={2.5} fill="#fff" />);
  return `<div class="pin-rsvp-badge rsvp-${status}">${icon}</div>`;
}

export function buildCategoryPinIcon(
  category: EventCategory,
  userInterest: UserInterest = null,
): L.DivIcon {
  const meta = getCategoryMeta(category);
  const Icon = DOM_ICONS[category] ?? Music;
  const iconSvg = renderToStaticMarkup(<Icon size={16} color="#fff" strokeWidth={2.5} />);
  const html = `<div class="event-pin category-pin" style="background-color:${meta.color}" title="${escapeHtml(meta.label)}">${iconSvg}${rsvpBadgeHtml(userInterest)}</div>`;
  return L.divIcon({ html, className: 'event-pin-wrap', iconSize: SINGLE_SIZE, iconAnchor: [17, 17] });
}

/** `friends` is already sorted (closest first). 1 → single avatar, 2-3 →
 *  cluster, 4+ → 3 avatars + "+N" badge. */
export function buildFriendPinIcon(
  friends: PinFriend[],
  userInterest: UserInterest = null,
): L.DivIcon {
  if (friends.length === 0) {
    return L.divIcon({ html: '', className: 'event-pin-wrap', iconSize: SINGLE_SIZE, iconAnchor: [17, 17] });
  }

  const rsvp = rsvpBadgeHtml(userInterest);

  if (friends.length === 1) {
    const f = friends[0];
    const ringClass = f.status === 'going' ? 'friend-going' : 'friend-interested';
    const html = `<div class="event-pin friend-pin ${ringClass}">${avatarInnerHtml(f)}${rsvp}</div>`;
    return L.divIcon({ html, className: 'event-pin-wrap', iconSize: SINGLE_SIZE, iconAnchor: [17, 17] });
  }

  const visible = friends.slice(0, MAX_STACK);
  const extra = friends.length - visible.length;
  const avatarsHtml = visible
    .map((f, i) => {
      const ringClass = f.status === 'going' ? 'cluster-going' : 'cluster-interested';
      return `<div class="cluster-avatar ${ringClass}" style="z-index:${MAX_STACK - i}">${avatarInnerHtml(f)}</div>`;
    })
    .join('');
  const badgeHtml = extra > 0 ? `<div class="pin-badge">+${extra}</div>` : '';
  const html = `<div class="event-pin friend-cluster">${avatarsHtml}${badgeHtml}${rsvp}</div>`;

  return L.divIcon({ html, className: 'event-pin-wrap', iconSize: CLUSTER_SIZE, iconAnchor: [32, 17] });
}
