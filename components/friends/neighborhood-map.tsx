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
        color: '#ffffff',
        weight: 0.5,
        opacity: 0.1,
      }
    }

    const isGoing = activity.going.length > 0
    const baseColor = isGoing ? '#22c55e' : '#3B7DD8'
    return {
      fillColor: baseColor,
      fillOpacity: isSelected ? 0.55 : 0.3,
      color: isSelected ? '#ffffff' : baseColor,
      weight: isSelected ? 2 : 1,
      opacity: isSelected ? 1 : 0.65,
    }
  }

  function onEachFeature(feature: Feature, layer: L.Layer) {
    const props = feature.properties as FeatureProps
    const activity = getActivity(feature)

    if (activity) {
      const { going, interested } = activity
      const parts: string[] = []
      if (going.length > 0) parts.push(`<span style="color:#22c55e">${going.length} going</span>`)
      if (interested.length > 0) parts.push(`<span style="color:#3B7DD8">${interested.length} interested</span>`)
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
      style={{ height: '420px', width: '100%', borderRadius: '16px', background: '#0F1523' }}
      zoomControl
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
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
