'use client'
import 'leaflet/dist/leaflet.css'
import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet'
import { NEIGHBORHOOD_CENTROIDS } from '@/lib/neighborhood-centroids'
import type { FriendActivityEvent } from './friend-calendar'

export type NeighborhoodActivity = {
  name: string
  going: FriendActivityEvent[]
  interested: FriendActivityEvent[]
}

type Props = {
  activities: NeighborhoodActivity[]
  selectedNeighborhood: string | null
  onSelectNeighborhood: (name: string) => void
}

export default function NeighborhoodMap({ activities, selectedNeighborhood, onSelectNeighborhood }: Props) {
  return (
    <MapContainer
      center={[40.742, -73.972]}
      zoom={12}
      style={{ height: '420px', width: '100%', borderRadius: '16px', background: '#131316' }}
      zoomControl
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      />
      {activities.map(({ name, going, interested }) => {
        const centroid = NEIGHBORHOOD_CENTROIDS[name]
        if (!centroid) return null

        const total = going.length + interested.length
        const radius = Math.max(9, Math.min(26, 8 + total * 3))
        const isGoing = going.length > 0
        const isSelected = selectedNeighborhood === name

        return (
          <CircleMarker
            key={name}
            center={[centroid.lat, centroid.lng]}
            radius={radius}
            pathOptions={{
              fillColor: isGoing ? '#22c55e' : '#FF5A28',
              fillOpacity: isSelected ? 1 : 0.72,
              color: isSelected ? '#ffffff' : 'transparent',
              weight: isSelected ? 2 : 0,
            }}
            eventHandlers={{
              click: () => onSelectNeighborhood(name),
            }}
          >
            <Tooltip direction="top" offset={[0, -radius - 2]} permanent={false}>
              <span style={{ fontWeight: 600, fontSize: 12 }}>{name}</span>
              {' — '}
              {isGoing
                ? <span style={{ color: '#22c55e' }}>{going.length} going</span>
                : <span style={{ color: '#FF5A28' }}>{interested.length} interested</span>
              }
            </Tooltip>
          </CircleMarker>
        )
      })}
    </MapContainer>
  )
}
