// A single fixed venue for a single-location source. Coordinates pin the map;
// neighborhood is intentionally omitted and filled by the processor's
// reverse-geocode so the label matches the rest of the events table. Distinct
// from venues/single-venue.ts (SingleVenue), which hardcodes a verified
// neighborhood to skip geocoding entirely.

export type FixedVenue = {
  name: string
  street_address: string
  borough: string
  latitude: number
  longitude: number
}
