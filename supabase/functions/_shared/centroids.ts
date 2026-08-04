// Mirror of lib/neighborhood-centroids.ts — last-resort geocoding fallback
// when neither address nor venue name resolves.

export const NEIGHBORHOOD_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  // Manhattan
  'Financial District':  { lat: 40.7075, lng: -74.0113 },
  'Tribeca':             { lat: 40.7163, lng: -74.0086 },
  'SoHo':                { lat: 40.7234, lng: -74.0030 },
  'NoHo':                { lat: 40.7279, lng: -73.9940 },
  'Nolita':              { lat: 40.7238, lng: -73.9965 },
  'Lower East Side':     { lat: 40.7150, lng: -73.9850 },
  'East Village':        { lat: 40.7265, lng: -73.9815 },
  'West Village':        { lat: 40.7337, lng: -74.0060 },
  'Greenwich Village':   { lat: 40.7307, lng: -74.0000 },
  'Chelsea':             { lat: 40.7465, lng: -74.0014 },
  'Flatiron District':   { lat: 40.7410, lng: -73.9897 },
  'Gramercy':            { lat: 40.7379, lng: -73.9842 },
  'Murray Hill':         { lat: 40.7479, lng: -73.9763 },
  "Hell's Kitchen":      { lat: 40.7600, lng: -73.9932 },
  'Midtown':             { lat: 40.7549, lng: -73.9840 },
  'Upper East Side':     { lat: 40.7736, lng: -73.9566 },
  'Upper West Side':     { lat: 40.7870, lng: -73.9754 },
  'Harlem':              { lat: 40.8116, lng: -73.9465 },
  'East Harlem':         { lat: 40.7957, lng: -73.9378 },
  'Washington Heights':  { lat: 40.8448, lng: -73.9392 },
  // Brooklyn
  'Williamsburg':        { lat: 40.7081, lng: -73.9571 },
  'Bushwick':            { lat: 40.6944, lng: -73.9213 },
  'DUMBO':               { lat: 40.7033, lng: -73.9880 },
  'Greenpoint':          { lat: 40.7242, lng: -73.9519 },
  'Park Slope':          { lat: 40.6681, lng: -73.9800 },
  'Bedford-Stuyvesant':  { lat: 40.6872, lng: -73.9418 },
  // Queens
  'Astoria':             { lat: 40.7721, lng: -73.9302 },
  'Long Island City':    { lat: 40.7448, lng: -73.9488 },
};
