// Native map (iOS + Android) — react-native-maps.
// Metro resolves this file when Platform is 'ios' or 'android'.
// Actual Google Maps / Apple Maps configuration + API keys come in Phase 3.

import MapView, { Marker, Region } from 'react-native-maps'
import { StyleSheet, View } from 'react-native'

export type MapMarker = {
  id: string
  latitude: number
  longitude: number
}

export type MapProps = {
  initialRegion?: Region
  markers?: MapMarker[]
  className?: string
}

const NYC_REGION: Region = {
  latitude: 40.7128,
  longitude: -74.006,
  latitudeDelta: 0.15,
  longitudeDelta: 0.15,
}

export function Map({ initialRegion = NYC_REGION, markers = [] }: MapProps) {
  return (
    <View style={styles.container}>
      <MapView style={styles.map} initialRegion={initialRegion}>
        {markers.map(m => (
          <Marker key={m.id} coordinate={{ latitude: m.latitude, longitude: m.longitude }} />
        ))}
      </MapView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
})
