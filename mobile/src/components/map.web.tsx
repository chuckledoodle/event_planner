// Web map — placeholder for now.
// Metro resolves this file when Platform is 'web'.
// TODO Phase 3: install `leaflet` + `react-leaflet` in mobile/ and render a real
// Leaflet map here, matching the Next.js Explore/Friends screens' tile source.
// Same public props signature as map.native.tsx so consumers are platform-agnostic.

import { Text, View } from 'react-native'

export type MapMarker = {
  id: string
  latitude: number
  longitude: number
}

export type MapProps = {
  initialRegion?: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }
  markers?: MapMarker[]
  className?: string
}

export function Map({ markers = [], className }: MapProps) {
  return (
    <View className={className ?? 'flex-1 items-center justify-center bg-slate-800'}>
      <Text className="text-sm text-slate-400">
        [web map placeholder — {markers.length} marker{markers.length === 1 ? '' : 's'}]
      </Text>
    </View>
  )
}
