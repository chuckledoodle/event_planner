'use client'
import 'leaflet/dist/leaflet.css'
import { useMemo } from 'react'
import { MapContainer, TileLayer, GeoJSON, Marker, Tooltip, Popup } from 'react-leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import type { PathOptions } from 'leaflet'
import neighborhoodData from '@/lib/neighborhood-boundaries.json'
import type { FriendActivityEvent } from './friend-calendar'
import { classifyEvent, type EventCategory } from '@/lib/event-categories'
import { buildCategoryPinIcon, buildFriendPinIcon, type PinFriend } from './event-pin'
import EventInterestButton from '@/app/(protected)/explore/_components/event-interest-button'
import Link from 'next/link'

export type PinMode = 'category' | 'friend'

/** Event the current user RSVPed to with coords, but no friend is attending. */
export type OwnEvent = {
  eventId: string
  title: string
  date: string
  venueName: string | null
  neighborhood: string | null
  latitude: number
  longitude: number
  externalUrl: string | null
  source: string
}

type Props = {
  events: FriendActivityEvent[]
  myOwnEvents?: OwnEvent[]
  mode: PinMode
  userInterestsByEventId?: Record<string, 'going' | 'interested'>
  highlightEventId?: string | null
}

type Grouped = {
  eventId: string
  title: string
  venueName: string | null
  externalUrl: string | null
  latitude: number
  longitude: number
  category: EventCategory
  friends: PinFriend[]
}

// Sort friends per event: closeness desc, then photo-having first, then name.
function sortFriends(a: PinFriend, b: PinFriend): number {
  if (b.closeness !== a.closeness) return b.closeness - a.closeness
  const aHasPhoto = a.photoUrl ? 1 : 0
  const bHasPhoto = b.photoUrl ? 1 : 0
  if (bHasPhoto !== aHasPhoto) return bHasPhoto - aHasPhoto
  return a.name.localeCompare(b.name)
}

function groupByEvent(events: FriendActivityEvent[], myOwnEvents: OwnEvent[]): Grouped[] {
  const map = new Map<string, Grouped>()
  for (const e of events) {
    if (e.latitude == null || e.longitude == null) continue
    let g = map.get(e.eventId)
    if (!g) {
      g = {
        eventId: e.eventId,
        title: e.title,
        venueName: e.venueName,
        externalUrl: e.externalUrl,
        latitude: e.latitude,
        longitude: e.longitude,
        category: classifyEvent({ title: e.title, venueName: e.venueName, source: e.source }),
        friends: [],
      }
      map.set(e.eventId, g)
    }
    if (!g.friends.some(f => f.id === e.friend.id)) {
      g.friends.push({
        id: e.friend.id,
        name: e.friend.name,
        photoUrl: e.friend.profilePhotoUrl,
        status: e.status,
        closeness: e.friend.closeness ?? 0,
      })
    }
  }
  // Events I RSVPed to but no friend is attending — no friend cluster to build,
  // just a category-styled pin with the RSVP badge added downstream.
  for (const m of myOwnEvents) {
    if (map.has(m.eventId)) continue
    map.set(m.eventId, {
      eventId: m.eventId,
      title: m.title,
      venueName: m.venueName,
      externalUrl: m.externalUrl,
      latitude: m.latitude,
      longitude: m.longitude,
      category: classifyEvent({ title: m.title, venueName: m.venueName, source: m.source }),
      friends: [],
    })
  }
  for (const g of map.values()) g.friends.sort(sortFriends)
  return [...map.values()]
}

const baseStyle: PathOptions = {
  fillOpacity: 0,
  color: '#9b8a6e',
  weight: 0.6,
  opacity: 0.22,
  dashArray: '3 5',
}

// "Bob, Carol & 2 others going" — with 2-name preview, "& N others" past that.
function shortList(friends: PinFriend[]): string {
  if (friends.length === 0) return ''
  const head = friends.slice(0, 2).map(f => f.name.split(' ')[0]).join(', ')
  const extra = friends.length - Math.min(2, friends.length)
  return extra > 0 ? `${head} & ${extra} other${extra === 1 ? '' : 's'}` : head
}

function TooltipSummary({ friends }: { friends: PinFriend[] }) {
  const going = friends.filter(f => f.status === 'going')
  const interested = friends.filter(f => f.status === 'interested')
  const parts: string[] = []
  if (going.length > 0) parts.push(`${shortList(going)} going`)
  if (interested.length > 0) parts.push(`${shortList(interested)} interested`)
  return <>{parts.join(' · ')}</>
}

function MiniAvatar({ f }: { f: PinFriend }) {
  return (
    <div className="mini-avatar">
      {f.photoUrl ? <img src={f.photoUrl} alt={f.name} /> : <span>{f.name.charAt(0).toUpperCase()}</span>}
    </div>
  )
}

function PopupBody({ g, userInterest }: { g: Grouped; userInterest: 'going' | 'interested' | null }) {
  const going = g.friends.filter(f => f.status === 'going')
  const interested = g.friends.filter(f => f.status === 'interested')
  return (
    <div>
      <Link href={`/events/${g.eventId}`} className="event-popup-title event-popup-title-link">
        {g.title}
      </Link>
      <div className="event-popup-venue">{g.venueName || 'Location TBA'}</div>
      <div className="event-popup-rsvp">
        <EventInterestButton eventId={g.eventId} userInterest={userInterest} />
      </div>
      {g.externalUrl && (
        <a
          href={g.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="event-popup-external"
        >
          View on source site <span aria-hidden="true">↗</span>
        </a>
      )}
      {going.length > 0 && (
        <div className="event-popup-section">
          <h4><span className="status-dot going" />Going ({going.length})</h4>
          {going.map(f => (
            <Link key={f.id} href={`/friends/${f.id}`} className="event-popup-friend">
              <MiniAvatar f={f} />
              <span>{f.name}</span>
            </Link>
          ))}
        </div>
      )}
      {interested.length > 0 && (
        <div className="event-popup-section">
          <h4><span className="status-dot interested" />Interested ({interested.length})</h4>
          {interested.map(f => (
            <Link key={f.id} href={`/friends/${f.id}`} className="event-popup-friend">
              <MiniAvatar f={f} />
              <span>{f.name}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export default function EventPinMap({ events, myOwnEvents = [], mode, userInterestsByEventId = {}, highlightEventId = null }: Props) {
  const grouped = useMemo(() => groupByEvent(events, myOwnEvents), [events, myOwnEvents])
  // Include my RSVP status in the key so the pin icon rebuilds when I toggle it
  const rerenderKey = `${mode}|${highlightEventId ?? ''}|${grouped.map(g => `${g.eventId}:${g.friends.length}:${userInterestsByEventId[g.eventId] ?? ''}`).join(',')}`

  return (
    <MapContainer
      ref={(m: unknown) => { if (typeof window !== 'undefined' && m) (window as unknown as { __map: unknown }).__map = m }}
      center={[40.742, -73.972]}
      zoom={12}
      className="h-[85dvh] sm:h-[70dvh] w-full rounded-none sm:rounded-2xl bg-[#e8e0d2]"
      zoomControl
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
      />
      <GeoJSON
        key="base-outlines"
        data={neighborhoodData as unknown as FeatureCollection}
        style={(() => baseStyle) as (f?: Feature) => PathOptions}
      />
      {grouped.map(g => {
        const myInterest = userInterestsByEventId[g.eventId] ?? null
        const isHighlighted = g.eventId === highlightEventId
        // If there are no friends attending (my-only event), fall back to the
        // category icon regardless of the current mode.
        const icon = mode === 'category' || g.friends.length === 0
          ? buildCategoryPinIcon(g.category, myInterest, isHighlighted)
          : buildFriendPinIcon(g.friends, myInterest, isHighlighted)
        return (
          <Marker
            key={`${rerenderKey}|${g.eventId}`}
            position={[g.latitude, g.longitude]}
            icon={icon}
          >
            {isHighlighted && (
              <Tooltip direction="top" offset={[0, -32]} permanent className="event-added-tooltip">
                Event added!
              </Tooltip>
            )}
            {!isHighlighted && (
              <Tooltip direction="top" offset={[0, -18]} className="nmap-tooltip" sticky>
                <span className="nmap-name">{g.title}</span>{g.venueName ? ` — ${g.venueName}` : ''}
                {mode === 'friend' && g.friends.length > 0 && (
                  <>
                    <br />
                    <TooltipSummary friends={g.friends} />
                  </>
                )}
              </Tooltip>
            )}
            <Popup className="event-popup-wrap" maxWidth={300} minWidth={220}>
              <PopupBody g={g} userInterest={userInterestsByEventId[g.eventId] ?? null} />
            </Popup>
          </Marker>
        )
      })}
    </MapContainer>
  )
}
