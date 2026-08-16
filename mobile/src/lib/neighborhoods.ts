// Mirror of web lib/neighborhoods.ts — kept in sync manually. Single source
// of truth for the app's curated NYC neighborhood list; the picker
// allowlist derives from it. Mobile calls the geocode Edge Function for
// coord resolution, so NEIGHBORHOOD_CENTROIDS lives here only for
// completeness / future direct use.
type Borough = 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island';
type NeighborhoodMeta = { borough: Borough; lat: number; lng: number };

export const NEIGHBORHOODS = {
  // Manhattan
  'Financial District':  { borough: 'Manhattan',      lat: 40.7075, lng: -74.0113 },
  'Tribeca':             { borough: 'Manhattan',      lat: 40.7163, lng: -74.0086 },
  'SoHo':                { borough: 'Manhattan',      lat: 40.7234, lng: -74.0030 },
  'NoHo':                { borough: 'Manhattan',      lat: 40.7279, lng: -73.9940 },
  'Nolita':              { borough: 'Manhattan',      lat: 40.7238, lng: -73.9965 },
  'Chinatown':           { borough: 'Manhattan',      lat: 40.7158, lng: -73.9970 },
  'Lower East Side':     { borough: 'Manhattan',      lat: 40.7150, lng: -73.9850 },
  'East Village':        { borough: 'Manhattan',      lat: 40.7265, lng: -73.9815 },
  'West Village':        { borough: 'Manhattan',      lat: 40.7337, lng: -74.0060 },
  'Greenwich Village':   { borough: 'Manhattan',      lat: 40.7307, lng: -74.0000 },
  'Chelsea':             { borough: 'Manhattan',      lat: 40.7465, lng: -74.0014 },
  'Flatiron District':   { borough: 'Manhattan',      lat: 40.7410, lng: -73.9897 },
  'Gramercy':            { borough: 'Manhattan',      lat: 40.7379, lng: -73.9842 },
  'Murray Hill':         { borough: 'Manhattan',      lat: 40.7479, lng: -73.9763 },
  "Hell's Kitchen":      { borough: 'Manhattan',      lat: 40.7600, lng: -73.9932 },
  'Midtown':             { borough: 'Manhattan',      lat: 40.7549, lng: -73.9840 },
  'Upper East Side':     { borough: 'Manhattan',      lat: 40.7736, lng: -73.9566 },
  'Upper West Side':     { borough: 'Manhattan',      lat: 40.7870, lng: -73.9754 },
  'Morningside Heights': { borough: 'Manhattan',      lat: 40.8090, lng: -73.9631 },
  'Harlem':              { borough: 'Manhattan',      lat: 40.8116, lng: -73.9465 },
  'East Harlem':         { borough: 'Manhattan',      lat: 40.7957, lng: -73.9378 },
  'Washington Heights':  { borough: 'Manhattan',      lat: 40.8448, lng: -73.9392 },
  'Inwood':              { borough: 'Manhattan',      lat: 40.8677, lng: -73.9212 },
  // Brooklyn
  'Brooklyn Heights':    { borough: 'Brooklyn',       lat: 40.6960, lng: -73.9930 },
  'DUMBO':               { borough: 'Brooklyn',       lat: 40.7033, lng: -73.9880 },
  'Fort Greene':         { borough: 'Brooklyn',       lat: 40.6893, lng: -73.9738 },
  'Clinton Hill':        { borough: 'Brooklyn',       lat: 40.6885, lng: -73.9660 },
  'Carroll Gardens':     { borough: 'Brooklyn',       lat: 40.6796, lng: -73.9989 },
  'Park Slope':          { borough: 'Brooklyn',       lat: 40.6681, lng: -73.9800 },
  'Prospect Heights':    { borough: 'Brooklyn',       lat: 40.6773, lng: -73.9682 },
  'Crown Heights':       { borough: 'Brooklyn',       lat: 40.6694, lng: -73.9422 },
  'Greenpoint':          { borough: 'Brooklyn',       lat: 40.7242, lng: -73.9519 },
  'Williamsburg':        { borough: 'Brooklyn',       lat: 40.7081, lng: -73.9571 },
  'Bushwick':            { borough: 'Brooklyn',       lat: 40.6944, lng: -73.9213 },
  'Bedford-Stuyvesant':  { borough: 'Brooklyn',       lat: 40.6872, lng: -73.9418 },
  'Sunset Park':         { borough: 'Brooklyn',       lat: 40.6553, lng: -74.0093 },
  // Queens
  'Long Island City':    { borough: 'Queens',         lat: 40.7448, lng: -73.9488 },
  'Astoria':             { borough: 'Queens',         lat: 40.7721, lng: -73.9302 },
  'Sunnyside':           { borough: 'Queens',         lat: 40.7433, lng: -73.9196 },
  'Jackson Heights':     { borough: 'Queens',         lat: 40.7557, lng: -73.8831 },
  'Flushing':            { borough: 'Queens',         lat: 40.7648, lng: -73.8331 },
  'Ridgewood':           { borough: 'Queens',         lat: 40.7085, lng: -73.9080 },
  'Forest Hills':        { borough: 'Queens',         lat: 40.7181, lng: -73.8455 },
  // Bronx
  'Mott Haven':          { borough: 'Bronx',          lat: 40.8115, lng: -73.9192 },
  'Belmont':             { borough: 'Bronx',          lat: 40.8531, lng: -73.8879 },
  // Staten Island
  'St. George':          { borough: 'Staten Island',  lat: 40.6440, lng: -74.0776 },
} as const satisfies Record<string, NeighborhoodMeta>;

export type Neighborhood = keyof typeof NEIGHBORHOODS;

export const APPROVED_NEIGHBORHOODS: readonly Neighborhood[] =
  Object.keys(NEIGHBORHOODS) as Neighborhood[];

// Derived — do not edit. Wide key type (Record<string>) matches web mirror.
export const NEIGHBORHOOD_CENTROIDS: Record<string, { lat: number; lng: number }> =
  Object.fromEntries(
    Object.entries(NEIGHBORHOODS).map(([name, m]) => [name, { lat: m.lat, lng: m.lng }]),
  );
