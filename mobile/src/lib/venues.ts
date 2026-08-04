// Popular NYC venues for the Explore filter picker. Full CURATED_VENUES
// coordinate map stays on the server (moved to geocode Edge Function).

export const POPULAR_VENUES = [
  // Manhattan
  'Madison Square Garden',
  'Carnegie Hall',
  'Lincoln Center',
  'Beacon Theatre',
  'Radio City Music Hall',
  'Terminal 5',
  'Webster Hall',
  'Le Poisson Rouge',
  'Racket NYC',
  'Sony Hall',
  'Irving Plaza',
  'Bowery Ballroom',
  'Mercury Lounge',
  "Arlene's Grocery",
  // Brooklyn
  'Barclays Center',
  'Brooklyn Steel',
  'Brooklyn Bowl',
  'Elsewhere',
  "Baby's All Right",
  'Warsaw',
  'Knockdown Center',
  'Rough Trade',
  'Music Hall of Williamsburg',
  // Queens
  'Citi Field',
  'Forest Hills Stadium',
  // Bronx
  'Yankee Stadium',
  // Outdoor / Parks
  'Prospect Park',
  'Central Park SummerStage',
  'Pier 17',
] as const;

export type Venue = (typeof POPULAR_VENUES)[number];
