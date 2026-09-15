// Mirror of lib/event-categories.ts, stripped of UI concerns (icons,
// colors). Only the classification rules + classifyEvent function.
// Kept in sync manually — if you tweak the keyword rules or add a new
// category, update:
//   - lib/event-categories.ts (web)
//   - mobile/src/lib/event-categories.ts (mobile)
//   - this file (edge functions)
//   - the event_category enum in supabase/migrations/ if adding a category
// then re-run scripts/backfill-event-categories.ts to reclassify.

export type EventCategory =
  | 'music' | 'nightlife' | 'comedy' | 'theater' | 'film' | 'art'
  | 'sports' | 'wellness' | 'talk' | 'community' | 'outdoors'
  | 'market' | 'volunteer'

const RULES: readonly { category: EventCategory; keywords: readonly string[] }[] = [
  { category: 'wellness',  keywords: ['yoga', 'meditation', 'wellness', 'spa', 'mindfulness', 'breathwork', 'reiki', 'sound bath', 'fitness', 'zumba', 'pilates', 'spin class', 'hiit', 'tai chi', 'cardio', 'barre', 'bootcamp', 'boot camp', 'crossfit', 'swim', 'swimming', 'lap swim', 'dance class', 'dance lesson', 'dance lessons', 'circuit training', 'interval training', 'strength training', 'workout', 'aerobics', 'bodyweight', 'kickboxing', 'stretching', 'dance fitness', 'senior fitness', 'hatha', 'vinyasa', 'bollyx', 'intensati', 'walking club'] },
  { category: 'volunteer', keywords: ['volunteer', 'volunteering', 'volunteers', 'cleanup', 'clean-up', 'stewardship', 'food bank', 'food drive', 'mutual aid', 'blood drive', 'give back', "it's my park", 'its my park', 'clean up', 'park cleanup', 'beach cleanup', 'shoreline cleanup', 'coastal cleanup', 'workday', 'work day', 'tree care', 'tree planting', 'plant trees', 'planting day', 'bulb planting', 'invasive species', 'invasives removal', 'weeding', 'mulching', 'forest restoration', 'habitat restoration', 'wetland restoration', 'shoreline restoration', 'oyster restoration', 'trail maintenance', 'community garden workday', 'garden workday'] },
  { category: 'nightlife', keywords: ['nightlife', 'nightclub', 'night club', 'dj set', 'dj night', 'party', 'rave', 'warehouse', 'late night', 'bar takeover', 'karaoke', 'cocktail', 'techno', 'electronic', 'edm', 'disco', 'house music', 'tech house', 'deep house', 'boiler room', 'b2b', 'dance party', 'club night', 'nowadays', 'good room', 'public records', 'house of yes', 'knockdown center', 'avant gardner', 'brooklyn mirage', 'bossa nova civic club'] },
  { category: 'comedy',    keywords: ['comedy', 'stand-up', 'stand up', 'improv', 'sketch', 'open mic'] },
  // Bare "theater/theatre" is intentionally NOT a keyword: too many NYC music/
  // film/comedy venues carry it (Beacon, Birdland, Paris, Kings). Match real
  // theater venues by name instead; the specific music/film rooms live in those
  // categories below.
  { category: 'theater',   keywords: ['play', 'musical', 'ballet', 'opera', 'dance performance', 'broadway', 'off-broadway', 'off broadway', 'new york city center', 'new world stages', 'longacre', 'nederlander', 'neil simon', 'minskoff', 'schoenfeld', 'richard rodgers', 'shubert theatre', 'winter garden theatre', 'gershwin theatre', 'lyceum theatre', 'booth theatre', 'imperial theatre', 'majestic theatre', 'st. james theatre', 'hudson theatre', 'circle in the square', 'vivian beaumont', 'lunt-fontanne', 'walter kerr', 'august wilson theatre', 'ethel barrymore', 'belasco theatre', 'palace theatre', 'stephen sondheim theatre'] },
  { category: 'film',      keywords: ['film', 'screening', 'cinema', 'movie', 'documentary', 'paris theater', 'film at lincoln center', 'ifc center', 'film forum', 'angelika', 'metrograph', 'quad cinema', 'nitehawk', 'anthology film archives', 'village east'] },
  { category: 'art',       keywords: ['art', 'gallery', 'exhibit', 'exhibition', 'museum', 'painting', 'sculpture', 'open studios', 'frick', 'icp'] },
  // Sits above sports so board / trivia game nights don't get classified as sports.
  { category: 'community', keywords: ['board game', 'board games', 'game night', 'game nights'] },
  { category: 'sports',    keywords: ['sports', 'game', 'match', 'race', 'marathon', 'basketball', 'soccer', 'football', 'baseball', 'tennis', 'run', 'running', 'runner', 'runners', 'racing'] },
  { category: 'talk',      keywords: ['talk', 'lecture', 'panel', 'reading', 'book launch', 'book club', 'author', 'symposium', 'workshop'] },
  { category: 'market',    keywords: ['market', 'greenmarket', 'farmers market', "farmer's market", 'farm market', 'fair', 'flea', 'bazaar', 'makers', 'zine', 'vintage', 'craft', 'smorgasburg'] },
  { category: 'outdoors',  keywords: ['outdoor', 'park', 'garden', 'waterfront', 'hike', 'hiking', 'hiker', 'hikers', 'walk', 'walking', 'nature', 'trail', 'beach', 'plaza'] },
  { category: 'music',     keywords: ['music', 'concert', 'jazz', 'band', 'live', 'symphony', 'chamber', 'recital', 'festival', 'session', 'set', 'music hall', 'jazz club', 'mercury lounge', 'bowery ballroom', 'bowery electric', 'bowery palace', 'sony hall', 'terminal 5', 'brooklyn steel', 'rockwood music hall', 'le poisson rouge', "baby's all right", 'iridium', 'rough trade', 'kings theatre', 'beacon theatre', 'apollo theater', 'united palace', 'brooklyn paramount', 'birdland'] },
]

const KEYWORD_RE = new Map<string, RegExp>(
  RULES.flatMap(r =>
    r.keywords.map(kw => [kw, new RegExp(`\\b${escapeRegex(kw)}\\b`)] as const),
  ),
)

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function wordIncludes(hay: string, kw: string): boolean {
  return KEYWORD_RE.get(kw)!.test(hay)
}

// Title wins over venue: an event titled "Jazz Night" at a park is music,
// not outdoors. Every rule is checked against title first, then venue as
// fallback, then community as final fallback.
export function classifyEvent(input: {
  title: string
  venueName?: string | null
  source?: string | null
}): EventCategory {
  const title = input.title.toLowerCase()
  const venue = (input.venueName ?? '').toLowerCase()

  for (const rule of RULES) {
    for (const kw of rule.keywords) {
      if (wordIncludes(title, kw)) return rule.category
    }
  }
  if (venue) {
    for (const rule of RULES) {
      for (const kw of rule.keywords) {
        if (wordIncludes(venue, kw)) return rule.category
      }
    }
  }
  return 'community'
}

// Kid / family / youth programming to throw out at ingest — this app targets
// 20s–30s "bring a friend" events. High-precision title match; applied by the
// nyc_gov + ticketmaster syncs (the curated LLM gate already excludes kids).
const KID_FAMILY_RE =
  /\b(kids?|children'?s?|child|toddlers?|babies|baby|infants?|preschool|pre-?k|kindergarten|story ?time|story hour|family|families|family-friendly|kid-friendly|youth|teens?|tweens?)\b/i
// Common branded children's shows (mostly Ticketmaster) that carry no generic
// keyword.
const KID_BRAND_RE =
  /disney on ice|disney junior|paw patrol|cocomelon|bluey|sesame street|peppa pig|gabby'?s dollhouse|wiggles/i

export function isKidFamilyEvent(text: string): boolean {
  return KID_FAMILY_RE.test(text) || KID_BRAND_RE.test(text)
}

// Civic notices / municipal service listings that NYC.gov publishes on its
// calendar but that nobody "attends" as a night out: agency office hours
// (HPD in Your District), recycling drop-offs, school-calendar markers, and
// bare holiday observances. Title-only, high precision. Applied by the
// nyc_gov sync. Err strict — Discover is a curated set.
const CIVIC_NOTICE_RE =
  /\bHPD\b|in your district|council district|community board|public hearing|know your rights|recycling event|e-?waste|\bshred(ding)?\b|(first|last) day of school|schools? (closed|open)\b/i
// Calendar observances that appear as a title with nothing else.
const OBSERVANCE_ONLY = new Set([
  'columbus day',
  'yom kippur',
  "italian heritage day/indigenous people's day",
])

// Ticket products that Ticketmaster lists as if they were events: season
// ticket memberships, ticket plans, parking, suites, presale deposits.
// Nobody "goes to" these. Title-only, high precision; paired in the
// ticketmaster sync with dates.spanMultipleDays, which the same listings
// set (one start time, a season-long span). 2026-09-15: "2026-27 Rangers
// Season Ticket Memberships" reached prod.
const TICKET_PRODUCT_RE =
  /season ticket|season pass|membership|ticket plan|mini plan|flex plan|partial plan|\bparking\b|(luxury|private|hospitality|vip) suites?|suite (experience|package|rental)|hospitality package|vip package|\bdeposit\b|pre-?sale|voucher|gift card/i

export function isTicketProductListing(title: string): boolean {
  return TICKET_PRODUCT_RE.test(title)
}

export function isCivicNoticeEvent(title: string): boolean {
  if (CIVIC_NOTICE_RE.test(title)) return true
  const bare = title.replace(/\\/g, '').trim().toLowerCase()
  return OBSERVANCE_ONLY.has(bare)
}
