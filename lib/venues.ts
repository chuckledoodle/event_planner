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
  'Arlene\'s Grocery',
  // Brooklyn
  'Barclays Center',
  'Brooklyn Steel',
  'Brooklyn Bowl',
  'Elsewhere',
  'Baby\'s All Right',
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
] as const

export type Venue = (typeof POPULAR_VENUES)[number]

export type VenueCoords = { lat: number; lng: number; canonical: string }

// Curated NYC venue → coordinate map. Populated by scripts/populate-venue-coords.ts
// against Mapbox Search Box, then hand-reviewed. Used as the first step in the
// server-side geocoding chain (see createUserEvent) so well-known venues resolve
// without a live API call and without ambiguous-name false matches.
//
// Keys are lowercased venue names for case-insensitive lookup. To add a venue,
// update scripts/populate-venue-coords.ts and rerun; hand-fix any bad matches
// before pasting the result back in.
export const CURATED_VENUES: Record<string, VenueCoords> = {
  'madison square garden': { lat: 40.7504665, lng: -73.9935158, canonical: 'Madison Square Garden' }, // Madison Square Garden — New York 10001, United States
  'carnegie hall': { lat: 40.764886405254856, lng: -73.97959531581954, canonical: 'Carnegie Hall' }, // Carnegie Hall — New York, New York 10019, United States
  'lincoln center': { lat: 40.77377, lng: -73.98434, canonical: 'Lincoln Center' }, // Lincoln Center Theater — New York, New York 10023, United States
  'beacon theatre': { lat: 40.780488, lng: -73.981128, canonical: 'Beacon Theatre' }, // Beacon Theatre — New York, New York 10023, United States
  'radio city music hall': { lat: 40.76006360949776, lng: -73.97982109077992, canonical: 'Radio City Music Hall' }, // Radio City Music Hall — New York, New York 10020, United States
  'webster hall': { lat: 40.7318068, lng: -73.9890993, canonical: 'Webster Hall' }, // Webster Hall — New York, New York 10003, United States
  'racket nyc': { lat: 40.743087, lng: -74.005729, canonical: 'Racket NYC' }, // Racket NYC — New York, New York 10011, United States
  'terminal 5': { lat: 40.7691, lng: -73.9887, canonical: 'Terminal 5' }, // hand-verified: 610 W 56th St, Hell's Kitchen (live Mapbox resolved to JFK)
  'sony hall': { lat: 40.759628, lng: -73.987022, canonical: 'Sony Hall' }, // Sony Hall — New York, New York 10036, United States
  'irving plaza': { lat: 40.734928, lng: -73.988449, canonical: 'Irving Plaza' }, // Irving Plaza — New York, New York 10003, United States
  'bowery ballroom': { lat: 40.7203661, lng: -73.9933432, canonical: 'Bowery Ballroom' }, // The Bowery Ballroom — New York, New York 10002, United States
  'mercury lounge': { lat: 40.72219, lng: -73.986639, canonical: 'Mercury Lounge' }, // The Mercury Lounge — New York, New York 10002, United States
  'arlene\'s grocery': { lat: 40.72133, lng: -73.98838, canonical: 'Arlene\'s Grocery' }, // Arlene's Grocery — New York, New York 10002, United States
  'barclays center': { lat: 40.6826509, lng: -73.9753674, canonical: 'Barclays Center' }, // Barclays Center — Brooklyn, New York 11217, United States
  'brooklyn steel': { lat: 40.719357, lng: -73.938797, canonical: 'Brooklyn Steel' }, // Brooklyn Steel — Brooklyn, New York 11222, United States
  'brooklyn bowl': { lat: 40.721879, lng: -73.957506, canonical: 'Brooklyn Bowl' }, // Brooklyn Bowl — Brooklyn, New York 11249, United States
  'elsewhere': { lat: 40.70967, lng: -73.923279, canonical: 'Elsewhere' }, // Elsewhere — Brooklyn, New York 11237, United States
  'baby\'s all right': { lat: 40.710128, lng: -73.963486, canonical: 'Baby\'s All Right' }, // Baby's All Right — Brooklyn, New York 11211, United States
  'knockdown center': { lat: 40.715183, lng: -73.913573, canonical: 'Knockdown Center' }, // Knockdown Center — Maspeth, New York 11378, United States
  'rough trade': { lat: 40.759513, lng: -73.980464, canonical: 'Rough Trade' }, // Rough Trade Above — New York, New York 10112, United States
  'music hall of williamsburg': { lat: 40.719153, lng: -73.961747, canonical: 'Music Hall of Williamsburg' }, // Music Hall of Williamsburg — Brooklyn, New York 11249, United States
  'citi field': { lat: 40.75631011658871, lng: -73.84535198575598, canonical: 'Citi Field' }, // Citi Field — Corona, New York 11368, United States
  'forest hills stadium': { lat: 40.71935457, lng: -73.84992058, canonical: 'Forest Hills Stadium' }, // Forest Hills Stadium — Forest Hills, New York 11375, United States
  'yankee stadium': { lat: 40.8296737, lng: -73.9261891, canonical: 'Yankee Stadium' }, // Yankee Stadium — Bronx, New York 10452, United States
  'central park summerstage': { lat: 40.77245208, lng: -73.96973749, canonical: 'Central Park SummerStage' }, // SummerStage in Central Park — New York, New York 10023, United States
  'pier 17': { lat: 40.7057417, lng: -74.0018248, canonical: 'Pier 17' }, // Pier 17 — New York, New York 10038, United States
  'blue note': { lat: 40.730816, lng: -74.00071, canonical: 'Blue Note' }, // Blue Note — New York, New York 10012, United States
  'village vanguard': { lat: 40.736034, lng: -74.001656, canonical: 'Village Vanguard' }, // Village Vanguard — New York, New York 10014, United States
  'smalls jazz club': { lat: 40.734406, lng: -74.002769, canonical: 'Smalls Jazz Club' }, // Smalls Jazz Club — New York, New York 10014, United States
  'birdland': { lat: 40.759033, lng: -73.989655, canonical: 'Birdland' }, // Birdland Jazz Club — New York, New York 10036, United States
  'the town hall': { lat: 40.756054, lng: -73.984528, canonical: 'The Town Hall' }, // The Town Hall — New York, New York 10036, United States
  'gramercy theatre': { lat: 40.739875, lng: -73.984963, canonical: 'Gramercy Theatre' }, // Gramercy Theatre — New York, New York 10010, United States
  'hammerstein ballroom': { lat: 40.752782, lng: -73.99423, canonical: 'Hammerstein Ballroom' }, // Hammerstein Ballroom — New York, New York 10001, United States
  '92ny': { lat: 40.7830644, lng: -73.95289666, canonical: '92NY' }, // 92NY Residence — New York, New York 10128, United States
  'joe\'s pub': { lat: 40.728965, lng: -73.99175, canonical: 'Joe\'s Pub' }, // Joe's Pub — New York, New York 10003, United States
  'nublu': { lat: 40.72562327, lng: -73.97794537, canonical: 'Nublu' }, // Nublu — New York, New York 10009, United States
  'comedy cellar': { lat: 40.730186, lng: -74.000481, canonical: 'Comedy Cellar' }, // Comedy Cellar — New York, New York 10012, United States
  'gotham comedy club': { lat: 40.744244, lng: -73.996452, canonical: 'Gotham Comedy Club' }, // Gotham Comedy Club NYC — New York, New York 10011, United States
  'stand up ny': { lat: 40.7593762, lng: -73.98617845, canonical: 'Stand Up NY' }, // Stand Up NY — New York, New York 10036, United States
  'broadway comedy club': { lat: 40.764492, lng: -73.985558, canonical: 'Broadway Comedy Club' }, // Broadway Comedy Club — New York, New York 10019, United States
  'new york comedy club': { lat: 40.738884, lng: -73.98085, canonical: 'New York Comedy Club' }, // New York Comedy Club - Midtown — New York, New York 10010, United States
  'public theater': { lat: 40.729076, lng: -73.991722, canonical: 'Public Theater' }, // The Public Theater — New York, New York 10003, United States
  'lincoln center theater': { lat: 40.77377, lng: -73.98434, canonical: 'Lincoln Center Theater' }, // Lincoln Center Theater — New York, New York 10023, United States
  'playwrights horizons': { lat: 40.75963, lng: -73.99548, canonical: 'Playwrights Horizons' }, // Playwrights Horizons — New York, New York 10036, United States
  'cherry lane theatre': { lat: 40.731312, lng: -74.005347, canonical: 'Cherry Lane Theatre' }, // Cherry Lane Theatre — New York, New York 10014, United States
  'new amsterdam theatre': { lat: 40.7559696, lng: -73.9880198, canonical: 'New Amsterdam Theatre' }, // New Amsterdam Theater — New York, New York 10036, United States
  'winter garden theatre': { lat: 40.761711, lng: -73.983725, canonical: 'Winter Garden Theatre' }, // Winter Garden Theatre — New York, New York 10019, United States
  'majestic theatre': { lat: 40.75836, lng: -73.988079, canonical: 'Majestic Theatre' }, // Majestic Theatre — New York, New York 10036, United States
  'richard rodgers theatre': { lat: 40.756866, lng: -73.988213, canonical: 'Richard Rodgers Theatre' }, // Richard Rodgers Theatre — New York, New York 10036, United States
  'metropolitan museum of art': { lat: 40.7794404, lng: -73.9634301, canonical: 'Metropolitan Museum of Art' }, // The Metropolitan Museum of Art — New York, New York 10028, United States
  'museum of modern art': { lat: 40.76135353, lng: -73.97767553, canonical: 'Museum of Modern Art' }, // The Museum of Modern Art — New York, New York 10019, United States
  'guggenheim museum': { lat: 40.7830139, lng: -73.9589603, canonical: 'Guggenheim Museum' }, // Solomon R. Guggenheim Museum — New York, New York 10128, United States
  'whitney museum': { lat: 40.739662, lng: -74.0089277, canonical: 'Whitney Museum' }, // Whitney Museum of American Art — New York, New York 10014, United States
  'american museum of natural history': { lat: 40.7806485127326, lng: -73.97457898241102, canonical: 'American Museum of Natural History' }, // American Museum of Natural History — New York, New York 10024, United States
  'new museum': { lat: 40.72234670565584, lng: -73.99283476173878, canonical: 'New Museum' }, // New Museum — New York, New York 10002, United States
  'the frick collection': { lat: 40.77127732984184, lng: -73.96714590489864, canonical: 'The Frick Collection' }, // The Frick Collection — New York, New York 10021, United States
  'the shed': { lat: 40.753452, lng: -74.002815, canonical: 'The Shed' }, // The Shed — New York, New York 10001, United States
  'bryant park': { lat: 40.754074, lng: -73.985012, canonical: 'Bryant Park' }, // Bryant Park — New York, New York 10018, United States
  'washington square park': { lat: 40.730824, lng: -73.997421, canonical: 'Washington Square Park' }, // Washington Square Park — New York, New York 10003, United States
  'union square park': { lat: 40.735648, lng: -73.990454, canonical: 'Union Square Park' }, // Union Square Park — New York, New York 10003, United States
  'rockefeller center': { lat: 40.75791, lng: -73.97766, canonical: 'Rockefeller Center' }, // Rockefeller Center — New York, New York, United States
  'the battery': { lat: 40.70288506, lng: -74.01625777, canonical: 'The Battery' }, // The Battery — New York 10004, United States
  'marquee new york': { lat: 40.750098, lng: -74.002814, canonical: 'Marquee New York' }, // Marquee New York — New York, New York 10001, United States
  'le bain': { lat: 40.740898, lng: -74.00817, canonical: 'Le Bain' }, // Le Bain — New York, New York 10014, United States
  'brooklyn academy of music': { lat: 40.686643, lng: -73.978138, canonical: 'Brooklyn Academy of Music' }, // Brooklyn Academy of Music — Brooklyn, New York 11217, United States
  'kings theatre': { lat: 40.646004, lng: -73.957291, canonical: 'Kings Theatre' }, // Kings Theatre — Brooklyn, New York 11226, United States
  'bell house': { lat: 40.67354, lng: -73.991583, canonical: 'Bell House' }, // The Bell House — Brooklyn, New York 11215, United States
  'union pool': { lat: 40.714971, lng: -73.951454, canonical: 'Union Pool' }, // Union Pool — Brooklyn, New York 11211, United States
  'littlefield': { lat: 40.67911, lng: -73.98353, canonical: 'Littlefield' }, // Littlefield — Brooklyn, New York 11217, United States
  'alphaville': { lat: 40.700546, lng: -73.925784, canonical: 'Alphaville' }, // Alphaville — Brooklyn, New York 11237, United States
  'the sultan room': { lat: 40.705612, lng: -73.922413, canonical: 'The Sultan Room' }, // The Sultan Room — Brooklyn, New York 11237, United States
  'tv eye': { lat: 40.69783094, lng: -73.90517445, canonical: 'TV Eye' }, // TV Eye — Ridgewood, New York 11385, United States
  'public records': { lat: 40.68207, lng: -73.98647, canonical: 'Public Records' }, // Public Records — Brooklyn, New York 11217, United States
  'good room': { lat: 40.726945, lng: -73.952884, canonical: 'Good Room' }, // Good Room — Brooklyn, New York 11222, United States
  'prospect park bandshell': { lat: 40.66570321, lng: -73.9644438, canonical: 'Prospect Park Bandshell' }, // Prospect Park Zoo — Brooklyn, New York 11225, United States
  'union hall': { lat: 40.676074, lng: -73.980082, canonical: 'Union Hall' }, // Union Hall — Brooklyn, New York 11215, United States
  'house of yes': { lat: 40.706751, lng: -73.923605, canonical: 'House of Yes' }, // House of Yes — Brooklyn, New York 11237, United States
  'mood ring': { lat: 40.697845, lng: -73.927, canonical: 'Mood Ring' }, // Mood Ring — Brooklyn, New York 11221, United States
  'bossa nova civic club': { lat: 40.697987, lng: -73.927968, canonical: 'Bossa Nova Civic Club' }, // Bossa Nova Civic Club — Brooklyn, New York 11221, United States
  'mccarren park': { lat: 40.7201928, lng: -73.95192625, canonical: 'McCarren Park' }, // McCarren Park Track — Brooklyn, New York 11222, United States
  'domino park': { lat: 40.714882, lng: -73.96785, canonical: 'Domino Park' }, // Domino Park — Brooklyn, New York 11249, United States
  'coney island amphitheater': { lat: 40.57291, lng: -73.98761, canonical: 'Coney Island Amphitheater' }, // Coney Island Amphitheater — Brooklyn, New York 11224, United States
  'brooklyn bridge park': { lat: 40.693383, lng: -73.999569, canonical: 'Brooklyn Bridge Park' }, // Brooklyn Bridge Park — Brooklyn, New York 11201, United States
  'st. ann\'s warehouse': { lat: 40.703508, lng: -73.992706, canonical: 'St. Ann\'s Warehouse' }, // St. Ann's Warehouse — Brooklyn, New York 11201, United States
  'roulette intermedium': { lat: 40.68558435, lng: -73.98075865, canonical: 'Roulette Intermedium' }, // Roulette Intermedium — Brooklyn, New York 11217, United States
  'threes brewing': { lat: 40.67977, lng: -73.982176, canonical: 'Threes Brewing' }, // Threes Brewing — Brooklyn, New York 11217, United States
  'pete\'s candy store': { lat: 40.718099, lng: -73.950193, canonical: 'Pete\'s Candy Store' }, // Pete's Candy Store — Brooklyn, New York 11211, United States
  'trans-pecos': { lat: 40.69702882, lng: -73.90626111, canonical: 'Trans-Pecos' }, // Trans-Pecos — Ridgewood, New York 11385, United States
  'h0l0': { lat: 40.694281, lng: -73.90219, canonical: 'H0L0' }, // H0L0 — Ridgewood, New York 11385, United States
  'flushing town hall': { lat: 40.76389, lng: -73.83001, canonical: 'Flushing Town Hall' }, // Flushing Town Hall — Flushing, New York 11354, United States
  'kupferberg center for the arts': { lat: 40.73767601, lng: -73.81565558, canonical: 'Kupferberg Center for the Arts' }, // Kupferberg Center for the Arts — Flushing, New York 11367, United States
  'arthur ashe stadium': { lat: 40.74988319, lng: -73.84694783, canonical: 'Arthur Ashe Stadium' }, // Arthur Ashe Stadium — Corona, New York 11368, United States
  'louis armstrong stadium': { lat: 40.75095378, lng: -73.8455238, canonical: 'Louis Armstrong Stadium' }, // Louis Armstrong Stadium — Corona, New York 11368, United States
  'moma ps1': { lat: 40.745555, lng: -73.947683, canonical: 'MoMA PS1' }, // MoMA PS1 — Long Island City, New York 11101, United States
  'queens museum': { lat: 40.739912, lng: -73.840657, canonical: 'Queens Museum' }, // Queens Museum — Forest Hills, New York 11375, United States
  'museum of the moving image': { lat: 40.756348, lng: -73.92395, canonical: 'Museum of the Moving Image' }, // Museum of the Moving Image — Astoria, New York 11106, United States
  'noguchi museum': { lat: 40.76696581, lng: -73.93785888, canonical: 'Noguchi Museum' }, // The Noguchi Museum — Astoria, New York 11106, United States
  'astoria park': { lat: 40.77668931, lng: -73.92594444, canonical: 'Astoria Park' }, // Astoria Park Running Track — Astoria, New York 11102, United States
  'gantry plaza state park': { lat: 40.74231227, lng: -73.96030827, canonical: 'Gantry Plaza State Park' }, // Gantry Plaza State Park — Long Island City, New York 11101, United States
  'bronx zoo': { lat: 40.8501457, lng: -73.87672487, canonical: 'Bronx Zoo' }, // Bronx Zoo — Bronx, New York 10460, United States
  'new york botanical garden': { lat: 40.86230106, lng: -73.8775212, canonical: 'New York Botanical Garden' }, // New York Botanical Garden — Bronx, New York 10458, United States
  'lehman center for the performing arts': { lat: 40.87255076, lng: -73.89336053, canonical: 'Lehman Center for the Performing Arts' }, // Lehman Center for the Performing Arts — Bronx, New York 10468, United States
  'wave hill': { lat: 40.89777, lng: -73.91138, canonical: 'Wave Hill' }, // Wave Hill — Bronx, New York 10471, United States
  'st. george theatre': { lat: 40.64223, lng: -74.077564, canonical: 'St. George Theatre' }, // St. George Theatre — Staten Island, New York 10301, United States
  'snug harbor cultural center': { lat: 40.64340989, lng: -74.10270467, canonical: 'Snug Harbor Cultural Center' }, // Snug Harbor Cultural Center and Botanical Garden — Staten Island, New York 10301, United States
  'governors island': { lat: 40.688065, lng: -74.017335, canonical: 'Governors Island' }, // Governors Island — New York, New York 10004, United States
  'brooklyn botanic garden': { lat: 40.6686244, lng: -73.96442111, canonical: 'Brooklyn Botanic Garden' }, // Brooklyn Botanic Garden — Brooklyn, New York 11225, United States
  'green-wood cemetery': { lat: 40.65812, lng: -73.99468, canonical: 'Green-Wood Cemetery' }, // The Green-Wood Cemetery — Brooklyn, New York 11232, United States
  'riverside park': { lat: 40.77585391, lng: -73.99172564, canonical: 'Riverside Park' }, // Riverside Park — New York, New York 10023, United States
  'high line': { lat: 40.755645, lng: -74.005564, canonical: 'High Line' }, // High Line — New York, New York 10001, United States
  'little island': { lat: 40.74204807, lng: -74.01028437, canonical: 'Little Island' }, // Little Island — New York, New York 10014, United States
  'madison square park': { lat: 40.741693, lng: -73.987196, canonical: 'Madison Square Park' }, // Madison Square Park — New York, New York 10010, United States
  'tompkins square park': { lat: 40.72602351, lng: -73.98345058, canonical: 'Tompkins Square Park' }, // Tompkins Square Park Greenmarket — New York, New York 10009, United States
  'hudson river park': { lat: 40.7288124, lng: -74.01220553, canonical: 'Hudson River Park' }, // Hudson River Park — New York, New York 10014, United States
  'east river park': { lat: 40.71216566, lng: -73.97691445, canonical: 'East River Park' }, // East River Park Field — New York, New York 10002, United States
  'fort tryon park': { lat: 40.85965871, lng: -73.93466721, canonical: 'Fort Tryon Park' }, // Fort Tryon Park Trust — New York, New York 10040, United States
  'marcus garvey park': { lat: 40.8044232, lng: -73.94376815, canonical: 'Marcus Garvey Park' }, // Marcus Garvey Park — New York, New York 10035, United States
  'carl schurz park': { lat: 40.77513239, lng: -73.94369462, canonical: 'Carl Schurz Park' }, // Carl Schurz Park — New York, New York 10128, United States
  'judson memorial church': { lat: 40.730219, lng: -73.998383, canonical: 'Judson Memorial Church' }, // Judson Memorial Church — New York, New York 10012, United States
  'cathedral of st. john the divine': { lat: 40.80288359, lng: -73.96118276, canonical: 'Cathedral of St. John the Divine' }, // The Cathedral School of St. John the Divine — New York, New York 10025, United States
  'fort greene park': { lat: 40.69146243, lng: -73.97528869, canonical: 'Fort Greene Park' }, // Fort Greene Park — Brooklyn, New York 11201, United States
  'sunset park': { lat: 40.637756, lng: -74.00721, canonical: 'Sunset Park' }, // Sunset Park — Brooklyn, New York, United States
  'herbert von king park': { lat: 40.689612, lng: -73.946732, canonical: 'Herbert Von King Park' }, // Herbert Von King Park — Brooklyn, New York 11216, United States
  'owl\'s head park': { lat: 40.6401337, lng: -74.03225064, canonical: 'Owl\'s Head Park' }, // Owl's Head Park — Brooklyn, New York 11220, United States
  'coney island boardwalk': { lat: 40.57328109, lng: -73.98080216, canonical: 'Coney Island Boardwalk' }, // Coney Island Boardwalk Garden — Brooklyn, New York 11224, United States
  'brighton beach': { lat: 40.577282, lng: -73.96331, canonical: 'Brighton Beach' }, // Brighton Beach — Brooklyn, New York, United States
  'manhattan beach brooklyn': { lat: 40.57688, lng: -73.95289, canonical: 'Manhattan Beach Brooklyn' }, // Manhattan Beach — Brooklyn, New York, United States
  'flushing meadows corona park': { lat: 40.75147, lng: -73.840075, canonical: 'Flushing Meadows Corona Park' }, // Flushing Meadows Corona Park — Flushing Meadows, New York 11368, United States
  'hunters point south park': { lat: 40.74229074, lng: -73.96068546, canonical: 'Hunters Point South Park' }, // Hunter's Point South Park — Long Island City, New York 11101, United States
  'forest park queens': { lat: 40.71107089, lng: -73.85376017, canonical: 'Forest Park Queens' }, // Queens Public Library at North Forest Park — Forest Hills, New York 11375, United States
  'van cortlandt park': { lat: 40.8905, lng: -73.89768, canonical: 'Van Cortlandt Park' }, // Van Cortlandt Park — Bronx, New York, United States
  'pelham bay park': { lat: 40.8758, lng: -73.81067, canonical: 'Pelham Bay Park' }, // Pelham Bay Park — Bronx, New York 10464, United States
  'orchard beach bronx': { lat: 40.865392, lng: -73.801193, canonical: 'Orchard Beach Bronx' }, // Orchard Beach Road — Bronx, New York 10464, United States
  'crotona park': { lat: 40.838492, lng: -73.89512625, canonical: 'Crotona Park' }, // Crotona Park — Bronx, New York 10457, United States
  'silver lake park staten island': { lat: 40.62731059, lng: -74.09228445, canonical: 'Silver Lake Park Staten Island' }, // Silver Lake Park — Staten Island, New York 10301, United States
  'great kills park': { lat: 40.54923639, lng: -74.12384692, canonical: 'Great Kills Park' }, // Great Kills Park — Staten Island, New York 10308, United States
  'schomburg center for research in black culture': { lat: 40.81472, lng: -73.94067, canonical: 'Schomburg Center for Research in Black Culture' }, // Schomburg Center for Research in Black Culture — New York, New York 10030, United States
  'brooklyn public library central': { lat: 40.672485, lng: -73.968208, canonical: 'Brooklyn Public Library Central' }, // Brooklyn Public Library - Central Branch — Brooklyn, New York 11238, United States
  'bronx library center': { lat: 40.86305957, lng: -73.89429047, canonical: 'Bronx Library Center' }, // Bronx Library Center — Bronx, New York 10458, United States
  'asia society new york': { lat: 40.769978, lng: -73.964539, canonical: 'Asia Society New York' }, // Asia Store At Asia Society — New York, New York 10021, United States
  'japan society new york': { lat: 40.75251, lng: -73.968287, canonical: 'Japan Society New York' }, // Japan Society — New York, New York 10017, United States
  'el museo del barrio': { lat: 40.79298, lng: -73.95206, canonical: 'El Museo del Barrio' }, // El Museo del Barrio — New York, New York 10029, United States
  'the jewish museum': { lat: 40.78540502444043, lng: -73.9571861922741, canonical: 'The Jewish Museum' }, // The Jewish Museum — New York, New York 10128, United States
  'museum of jewish heritage': { lat: 40.705959, lng: -74.018555, canonical: 'Museum of Jewish Heritage' }, // Museum of Jewish Heritage — New York, New York 10280, United States
  'national museum of the american indian nyc': { lat: 40.70405871692013, lng: -74.0137479454279, canonical: 'National Museum of the American Indian NYC' }, // National Museum of the American Indian — New York, New York 10004, United States
  'chelsea market': { lat: 40.7425, lng: -74.006104, canonical: 'Chelsea Market' }, // Chelsea Market — New York, New York 10011, United States
  'essex market': { lat: 40.718021, lng: -73.98848, canonical: 'Essex Market' }, // Essex Market — New York, New York 10002, United States
  'union square greenmarket': { lat: 40.73648843, lng: -73.99050474, canonical: 'Union Square Greenmarket' }, // Union Square Greenmarket — New York, New York 10003, United States
  'le poisson rouge': { lat: 40.728912, lng: -74.000659, canonical: 'Le Poisson Rouge' },
  'warsaw': { lat: 40.728298, lng: -73.957132, canonical: 'Warsaw' },
  'prospect park': { lat: 40.67264, lng: -73.96965, canonical: 'Prospect Park' },
  'jazz at lincoln center': { lat: 40.76865, lng: -73.98275, canonical: 'Jazz at Lincoln Center' },
  'the box': { lat: 40.719658, lng: -73.993073, canonical: 'The Box' },
  '1 oak': { lat: 40.73815, lng: -73.99249, canonical: '1 OAK' },
  'saint vitus bar': { lat: 40.720858, lng: -73.948375, canonical: 'Saint Vitus Bar' },
  'drom': { lat: 40.726332, lng: -73.98333, canonical: 'Drom' },
  'bric house': { lat: 40.692392, lng: -73.98826, canonical: 'BRIC House' },
}

export function lookupCuratedVenue(name: string): VenueCoords | null {
  return CURATED_VENUES[name.trim().toLowerCase()] ?? null
}
