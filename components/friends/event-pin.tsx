import { renderToStaticMarkup } from 'react-dom/server'
import L from 'leaflet'
import { Check, Bookmark } from 'lucide-react'
import { getCategoryMeta, type EventCategory } from '@/lib/event-categories'

export type PinFriend = {
  id: string
  name: string
  photoUrl: string | null
  status: 'going' | 'interested'
  closeness: number
}

export type UserInterest = 'going' | 'interested' | null

const SINGLE_SIZE: L.PointExpression = [34, 34]
const CLUSTER_SIZE: L.PointExpression = [64, 34]
const MAX_STACK = 3

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, m =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]!)
  )
}

function avatarInnerHtml(friend: PinFriend): string {
  return friend.photoUrl
    ? `<img src="${escapeHtml(friend.photoUrl)}" alt="${escapeHtml(friend.name)}" />`
    : `<span>${escapeHtml(friend.name.charAt(0).toUpperCase())}</span>`
}

/** Small colored corner badge showing my RSVP status. Empty string when null. */
function rsvpBadgeHtml(status: UserInterest): string {
  if (!status) return ''
  const icon = status === 'going'
    ? renderToStaticMarkup(<Check size={13} color="#fff" strokeWidth={4} />)
    : renderToStaticMarkup(<Bookmark size={12} color="#fff" strokeWidth={2.5} fill="#fff" />)
  return `<div class="pin-rsvp-badge rsvp-${status}">${icon}</div>`
}

export function buildCategoryPinIcon(category: EventCategory, userInterest: UserInterest = null, highlighted = false): L.DivIcon {
  const meta = getCategoryMeta(category)
  const iconSvg = renderToStaticMarkup(
    <meta.icon size={16} color="#fff" strokeWidth={2.5} />
  )
  const html = `<div class="event-pin category-pin" style="background-color:${meta.color}" title="${escapeHtml(meta.label)}">${iconSvg}${rsvpBadgeHtml(userInterest)}</div>`
  return L.divIcon({
    html,
    className: `event-pin-wrap${highlighted ? ' highlighted' : ''}`,
    iconSize: SINGLE_SIZE,
    iconAnchor: [17, 17],
  })
}

/**
 * `friends` is already sorted (closest first). Renders:
 *   1 friend  → single ringed avatar
 *   2–3       → overlapping cluster
 *   4+        → 3 avatars + "+N" badge
 */
export function buildFriendPinIcon(friends: PinFriend[], userInterest: UserInterest = null, highlighted = false): L.DivIcon {
  const wrapClass = `event-pin-wrap${highlighted ? ' highlighted' : ''}`

  if (friends.length === 0) {
    // Callers hitting this branch should use buildCategoryPinIcon instead
    return L.divIcon({ html: '', className: wrapClass, iconSize: SINGLE_SIZE, iconAnchor: [17, 17] })
  }

  const rsvp = rsvpBadgeHtml(userInterest)

  if (friends.length === 1) {
    const f = friends[0]
    const ringClass = f.status === 'going' ? 'friend-going' : 'friend-interested'
    const html = `<div class="event-pin friend-pin ${ringClass}">${avatarInnerHtml(f)}${rsvp}</div>`
    return L.divIcon({
      html,
      className: wrapClass,
      iconSize: SINGLE_SIZE,
      iconAnchor: [17, 17],
    })
  }

  const visible = friends.slice(0, MAX_STACK)
  const extra = friends.length - visible.length
  const avatarsHtml = visible
    .map((f, i) => {
      const ringClass = f.status === 'going' ? 'cluster-going' : 'cluster-interested'
      return `<div class="cluster-avatar ${ringClass}" style="z-index:${MAX_STACK - i}">${avatarInnerHtml(f)}</div>`
    })
    .join('')
  const badgeHtml = extra > 0 ? `<div class="pin-badge">+${extra}</div>` : ''
  const html = `<div class="event-pin friend-cluster">${avatarsHtml}${badgeHtml}${rsvp}</div>`

  return L.divIcon({
    html,
    className: wrapClass,
    iconSize: CLUSTER_SIZE,
    iconAnchor: [32, 17],
  })
}
