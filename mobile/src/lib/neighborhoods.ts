// Approved NYC neighborhood list for the Explore filter picker.
// Full source with polygon lookup + Mapbox geocoding stays on the server
// (moved to Supabase Edge Functions for mobile); this file only mirrors the
// list clients need to render.

export const APPROVED_NEIGHBORHOODS = [
  // Manhattan
  'Financial District', 'Tribeca', 'SoHo', 'NoHo', 'Nolita', 'Chinatown',
  'Lower East Side', 'East Village', 'West Village', 'Greenwich Village',
  'Chelsea', 'Flatiron District', 'Gramercy', 'Murray Hill', "Hell's Kitchen",
  'Midtown', 'Upper East Side', 'Upper West Side', 'Morningside Heights',
  'Harlem', 'East Harlem', 'Washington Heights', 'Inwood',
  // Brooklyn
  'Brooklyn Heights', 'DUMBO', 'Fort Greene', 'Clinton Hill', 'Carroll Gardens',
  'Park Slope', 'Prospect Heights', 'Crown Heights', 'Greenpoint', 'Williamsburg',
  'Bushwick', 'Bedford-Stuyvesant', 'Sunset Park',
  // Queens
  'Long Island City', 'Astoria', 'Sunnyside', 'Jackson Heights', 'Flushing',
  'Ridgewood', 'Forest Hills',
  // Bronx
  'Mott Haven', 'Belmont',
  // Staten Island
  'St. George',
] as const;

export type Neighborhood = (typeof APPROVED_NEIGHBORHOODS)[number];
