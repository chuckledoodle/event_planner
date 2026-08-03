import pointInPolygon from 'npm:point-in-polygon@1'
import geoData from './nyc-neighborhoods.json' with { type: 'json' }

type PolygonFeature = {
  type: 'Feature'
  properties: { canonical_name: string; nta_name: string; boro_name: string }
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] }
}

const FEATURES = (geoData as { features: PolygonFeature[] }).features

export function lookupNeighborhoodByCoords(lat: number, lng: number): string | null {
  const point: [number, number] = [lng, lat]
  for (const feature of FEATURES) {
    if (feature.geometry.type === 'MultiPolygon') {
      for (const polygon of feature.geometry.coordinates) {
        if (pointInPolygon(point, polygon[0])) return feature.properties.canonical_name
      }
    } else {
      if (pointInPolygon(point, feature.geometry.coordinates[0])) {
        return feature.properties.canonical_name
      }
    }
  }
  return null
}

type ForwardResult = { lat: number; lng: number; neighborhood: string | null }

export async function forwardGeocode(address: string): Promise<ForwardResult | null> {
  const token = Deno.env.get('MAPBOX_ACCESS_TOKEN')
  if (!token) return null

  const params = new URLSearchParams({
    q: `${address}, New York City`,
    access_token: token,
    country: 'us',
    proximity: '-74.0060,40.7128',
    limit: '1',
  })

  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`)
    if (!res.ok) return null
    const data = await res.json()
    const first = data?.features?.[0]
    if (!first?.geometry?.coordinates) return null
    const [lng, lat] = first.geometry.coordinates as [number, number]
    return { lat, lng, neighborhood: lookupNeighborhoodByCoords(lat, lng) }
  } catch {
    return null
  }
}
