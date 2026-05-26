'use client'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { MapContainer, TileLayer, GeoJSON } from 'react-leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import type { PathOptions } from 'leaflet'
import neighborhoodData from '@/lib/neighborhood-boundaries.json'
import type { FriendActivityEvent } from './friend-calendar'

export type NeighborhoodActivity = {
  name: string
  going: FriendActivityEvent[]
  interested: FriendActivityEvent[]
}

type FeatureProps = {
  name: string
  ntaname: string
  aliases?: string[]
}

type Props = {
  activities: NeighborhoodActivity[]
  selectedNeighborhood: string | null
  onSelectNeighborhood: (name: string) => void
}

export default function NeighborhoodMap({ activities, selectedNeighborhood, onSelectNeighborhood }: Props) {
  const activityByName = new Map(activities.map(a => [a.name, a]))

  function getActivity(feature: Feature): NeighborhoodActivity | undefined {
    const props = feature.properties as FeatureProps
    return activityByName.get(props.name)
      ?? props.aliases?.map(a => activityByName.get(a)).find(Boolean)
  }

  function styleFeature(feature?: Feature): PathOptions {
    if (!feature) return {}
    const props = feature.properties as FeatureProps
    const activity = getActivity(feature)
    const isSelected =
      selectedNeighborhood === props.name ||
      (props.aliases?.includes(selectedNeighborhood ?? '') ?? false)

    if (!activity) {
      return {
        fillOpacity: 0,
        color: '#9b8a6e',
        weight: 0.8,
        opacity: 0.25,
        dashArray: '3 5',
        lineCap: 'round' as CanvasLineCap,
        lineJoin: 'round' as CanvasLineJoin,
      }
    }

    const isGoing = activity.going.length > 0
    const fillColor = isGoing ? '#15803d' : '#1d4ed8'
    const strokeColor = isGoing ? '#22c55e' : '#3b82f6'

    return {
      fillColor,
      fillOpacity: isSelected ? 0.52 : 0.28,
      color: isSelected ? '#ffffff' : strokeColor,
      weight: isSelected ? 2.5 : 1.8,
      opacity: isSelected ? 1 : 0.75,
      dashArray: isSelected ? undefined : '7 4',
      lineCap: 'round' as CanvasLineCap,
      lineJoin: 'round' as CanvasLineJoin,
    }
  }

  function onEachFeature(feature: Feature, layer: L.Layer) {
    const props = feature.properties as FeatureProps
    const activity = getActivity(feature)

    if (activity) {
      const { going, interested } = activity
      const parts: string[] = []
      if (going.length > 0) parts.push(`<span style="color:#22c55e">${going.length} going</span>`)
      if (interested.length > 0) parts.push(`<span style="color:#60a5fa">${interested.length} interested</span>`)
      layer.bindTooltip(
        `<span class="nmap-name">${props.name}</span> — ${parts.join(' · ')}`,
        { sticky: true, className: 'nmap-tooltip' },
      )
      layer.on('click', () => onSelectNeighborhood(props.name))
    } else {
      layer.bindTooltip(
        `<span class="nmap-name">${props.name}</span>`,
        { sticky: true, className: 'nmap-tooltip' },
      )
    }
  }

  const mapKey = `${selectedNeighborhood}|${activities.map(a => `${a.name}:${a.going.length}:${a.interested.length}`).join(',')}`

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
        key={mapKey}
        data={neighborhoodData as unknown as FeatureCollection}
        style={styleFeature}
        onEachFeature={onEachFeature}
      />
    </MapContainer>
  )
}
