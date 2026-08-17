// Mirror of web lib/event-categories.ts, but with lucide-react-native icons.
// Category rules kept in sync manually — if the web list changes, port it here.

import {
  Music, Martini, Laugh, Drama, Film, Palette, Utensils, Trophy,
  Sparkles, BookOpen, Users, Trees, Store, Baby, Shirt,
  type LucideIcon,
} from 'lucide-react-native';

export type EventCategory =
  | 'music' | 'nightlife' | 'comedy' | 'theater' | 'film' | 'art'
  | 'food' | 'sports' | 'wellness' | 'talk' | 'community' | 'outdoors'
  | 'market' | 'kids' | 'fashion';

export type CategoryMeta = {
  value: EventCategory;
  label: string;
  icon: LucideIcon;
  color: string;
};

export const CATEGORIES: readonly CategoryMeta[] = [
  { value: 'music',     label: 'Music',           icon: Music,     color: '#a855f7' },
  { value: 'nightlife', label: 'Nightlife',       icon: Martini,   color: '#ec4899' },
  { value: 'comedy',    label: 'Comedy',          icon: Laugh,     color: '#f59e0b' },
  { value: 'theater',   label: 'Theater',         icon: Drama,     color: '#dc2626' },
  { value: 'film',      label: 'Film',            icon: Film,      color: '#6366f1' },
  { value: 'art',       label: 'Art',             icon: Palette,   color: '#f97316' },
  { value: 'food',      label: 'Food & Drink',    icon: Utensils,  color: '#ef4444' },
  { value: 'sports',    label: 'Sports',          icon: Trophy,    color: '#0ea5e9' },
  { value: 'wellness',  label: 'Wellness',        icon: Sparkles,  color: '#14b8a6' },
  { value: 'talk',      label: 'Talk / Books',    icon: BookOpen,  color: '#8b5cf6' },
  { value: 'community', label: 'Community',       icon: Users,     color: '#64748b' },
  { value: 'outdoors',  label: 'Outdoors',        icon: Trees,     color: '#22c55e' },
  { value: 'market',    label: 'Market / Fair',   icon: Store,     color: '#eab308' },
  { value: 'kids',      label: 'Kids / Family',   icon: Baby,      color: '#38bdf8' },
  { value: 'fashion',   label: 'Fashion',         icon: Shirt,     color: '#d946ef' },
] as const;

const META_BY_VALUE = new Map(CATEGORIES.map((c) => [c.value, c] as const));

export function getCategoryMeta(cat: EventCategory): CategoryMeta {
  return META_BY_VALUE.get(cat) ?? CATEGORIES.find((c) => c.value === 'community')!;
}

// First-match-wins keyword rules — order matters (specific → broad).
const RULES: readonly { category: EventCategory; keywords: readonly string[] }[] = [
  { category: 'wellness',  keywords: ['yoga', 'meditation', 'wellness', 'spa', 'mindfulness', 'breathwork', 'reiki', 'sound bath', 'fitness', 'zumba', 'pilates', 'spin class', 'hiit', 'tai chi', 'cardio', 'barre', 'bootcamp', 'boot camp', 'crossfit', 'swim', 'swimming', 'lap swim', 'dance class', 'dance lesson', 'dance lessons'] },
  { category: 'kids',      keywords: ['kids', 'family', 'child', 'children', 'toddler', 'storytime', 'story time', 'playground'] },
  { category: 'nightlife', keywords: ['nightlife', 'nightclub', 'night club', 'dj set', 'dj night', 'party', 'rave', 'warehouse', 'late night', 'bar takeover', 'karaoke', 'cocktail'] },
  { category: 'comedy',    keywords: ['comedy', 'stand-up', 'stand up', 'improv', 'sketch', 'open mic'] },
  { category: 'theater',   keywords: ['theater', 'theatre', 'theaters', 'theatres', 'play', 'musical', 'ballet', 'opera', 'dance performance', 'broadway', 'off-broadway', 'off broadway', 'lincoln center', 'new york city center', 'new world stages'] },
  { category: 'film',      keywords: ['film', 'screening', 'cinema', 'movie', 'documentary'] },
  { category: 'art',       keywords: ['art', 'gallery', 'exhibit', 'exhibition', 'museum', 'painting', 'sculpture', 'open studios', 'frick', 'icp'] },
  { category: 'food',      keywords: ['food', 'dinner', 'brunch', 'tasting', 'pop-up', 'supper', 'chef', 'restaurant', 'eat', 'menu', 'cook', 'cooking', 'bake', 'baker', 'bakers', 'bakery', 'baking'] },
  // Sits above sports so board / trivia game nights don't get classified as sports.
  { category: 'community', keywords: ['board game', 'board games', 'game night', 'game nights'] },
  { category: 'sports',    keywords: ['sports', 'game', 'match', 'race', 'marathon', 'basketball', 'soccer', 'football', 'baseball', 'tennis', 'run', 'running', 'runner', 'runners', 'racing'] },
  { category: 'talk',      keywords: ['talk', 'lecture', 'panel', 'reading', 'book launch', 'book club', 'author', 'symposium', 'workshop'] },
  { category: 'market',    keywords: ['market', 'greenmarket', 'farmers market', "farmer's market", 'farm market', 'fair', 'flea', 'bazaar', 'makers', 'zine', 'vintage', 'craft', 'smorgasburg'] },
  { category: 'outdoors',  keywords: ['outdoor', 'park', 'garden', 'waterfront', 'hike', 'hiking', 'hiker', 'hikers', 'walk', 'walking', 'nature', 'trail', 'beach', 'plaza'] },
  { category: 'fashion',   keywords: ['fashion', 'runway', 'designer', 'style', 'trunk show'] },
  { category: 'music',     keywords: ['music', 'concert', 'jazz', 'band', 'live', 'symphony', 'chamber', 'recital', 'festival', 'session', 'set', 'music hall', 'jazz club', 'mercury lounge', 'bowery ballroom', 'bowery electric', 'bowery palace', 'sony hall', 'terminal 5', 'brooklyn steel', 'rockwood music hall', 'le poisson rouge', "baby's all right", 'iridium', 'rough trade'] },
];

// Word-boundary matching so short keywords like "run" don't match inside
// "trunk show" or "brunch". Regexes precompiled once at module load.
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const KEYWORD_RE = new Map<string, RegExp>(
  RULES.flatMap((r) =>
    r.keywords.map((kw) => [kw, new RegExp(`\\b${escapeRegex(kw)}\\b`)] as const),
  ),
);

function wordIncludes(hay: string, kw: string): boolean {
  return KEYWORD_RE.get(kw)!.test(hay);
}

// Title wins over venue: an event titled "Jazz Night" at a park is music, not
// outdoors. Check every rule against title first, then fall back to venue.
export function classifyEvent(input: {
  title: string;
  venueName?: string | null;
  source?: string | null;
}): EventCategory {
  const title = input.title.toLowerCase();
  const venue = (input.venueName ?? '').toLowerCase();

  for (const rule of RULES) {
    for (const kw of rule.keywords) {
      if (wordIncludes(title, kw)) return rule.category;
    }
  }
  if (venue) {
    for (const rule of RULES) {
      for (const kw of rule.keywords) {
        if (wordIncludes(venue, kw)) return rule.category;
      }
    }
  }
  return 'community';
}
