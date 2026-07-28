import { renderToStaticMarkup } from 'react-dom/server'
import L from 'leaflet'
import { getCategoryMeta, type EventCategory } from '@/lib/event-categories'

export type PinFriend = {
  id: string
  name: string
  photoUrl: string | null
  status: 'going' | 'interested'
}

const SIZE = 32

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, m =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]!)
  )
}

export function buildCategoryPinIcon(category: EventCategory): L.DivIcon {
  const meta = getCategoryMeta(category)
  const iconSvg = renderToStaticMarkup(
    <meta.icon size={16} color="#fff" strokeWidth={2.5} />
  )
  const html = `<div class="event-pin category-pin" style="background-color:${meta.color}" title="${escapeHtml(meta.label)}">${iconSvg}</div>`
  return L.divIcon({
    html,
    className: 'event-pin-wrap',
    iconSize: [SIZE, SIZE],
    iconAnchor: [SIZE / 2, SIZE / 2],
  })
}

export function buildFriendPinIcon(friends: PinFriend[]): L.DivIcon {
  const primary = friends[0]
  const extraCount = friends.length - 1
  const isGoing = friends.some(f => f.status === 'going')

  const avatarHtml = primary.photoUrl
    ? `<img src="${escapeHtml(primary.photoUrl)}" alt="${escapeHtml(primary.name)}" />`
    : `<span>${escapeHtml(primary.name.charAt(0).toUpperCase())}</span>`

  const badgeHtml = extraCount > 0
    ? `<div class="pin-badge">+${extraCount}</div>`
    : ''

  const html = `<div class="event-pin friend-pin ${isGoing ? 'friend-going' : 'friend-interested'}">${avatarHtml}${badgeHtml}</div>`

  return L.divIcon({
    html,
    className: 'event-pin-wrap',
    iconSize: [SIZE, SIZE],
    iconAnchor: [SIZE / 2, SIZE / 2],
  })
}
