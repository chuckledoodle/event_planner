'use client'
import 'leaflet/dist/leaflet.css'
import { useMemo } from 'react'
import { MapContainer, TileLayer, GeoJSON, Marker, Tooltip } from 'react-leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import type { PathOptions } from 'leaflet'
import neighborhoodData from '@/lib/neighborhood-boundaries.json'
import type { FriendActivityEvent } from './friend-calendar'
import { classifyEvent } from '@/lib/event-categories'
import { buildCategoryPinIcon, buildFriendPinIcon, type PinFriend } from './event-pin'

export type PinMode = 'category' | 'friend'

type Props = {
  events: FriendActivityEvent[]
  mode: PinMode
}

type Grouped = {
  eventId: string
  title: string
  venueName: string
  latitude: number
  longitude: number
  category: ReturnType<typeof classifyEvent>
  friends: PinFriend[]
}

function groupByEvent(events: FriendActivityEvent[]): Grouped[] {
  const map = new Map<string, Grouped>()
  for (const e of events) {
    if (e.latitude == null || e.longitude == null) continue
    let g = map.get(e.eventId)
    if (!g) {
      g = {
        eventId: e.eventId,
        title: e.title,
        venueName: e.venueName,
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
      })
    }
  }
  return [...map.values()]
}

const baseStyle: PathOptions = {
  fillOpacity: 0,
  color: '#9b8a6e',
  weight: 0.6,
  opacity: 0.22,
  dashArray: '3 5',
}

function baseFeatureStyle(): PathOptions {
  return baseStyle
}

export default function EventPinMap({ events, mode }: Props) {
  const grouped = useMemo(() => groupByEvent(events), [events])
  // Rebuild pin icons when mode or friend list changes
  const rerenderKey = `${mode}|${grouped.map(g => `${g.eventId}:${g.friends.length}`).join(',')}`

  return (
    <MapContainer
      center={[40.742, -73.972]}
      zoom={12}
      style={{ height: '420px', width: '100%', borderRadius: '16px', background: '#e8e0d2' }}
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
        style={baseFeatureStyle as (f?: Feature) => PathOptions}
      />
      {grouped.map(g => {
        const icon = mode === 'category'
          ? buildCategoryPinIcon(g.category)
          : buildFriendPinIcon(g.friends)
        const others = g.friends.slice(1).map(f => f.name).join(', ')
        return (
          <Marker
            key={`${rerenderKey}|${g.eventId}`}
            position={[g.latitude, g.longitude]}
            icon={icon}
          >
            <Tooltip direction="top" offset={[0, -18]} className="nmap-tooltip" sticky>
              <span className="nmap-name">{g.title}</span> — {g.venueName}
              {mode === 'friend' && g.friends.length > 0 && (
                <>
                  <br />
                  {g.friends[0].name} ({g.friends[0].status})
                  {others && <> · +{g.friends.length - 1} more: {others}</>}
                </>
              )}
            </Tooltip>
          </Marker>
        )
      })}
    </MapContainer>
  )
}
