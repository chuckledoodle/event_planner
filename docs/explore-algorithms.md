# Our Atlas Explore mode — ranking algorithm

**Where it lives.** `mobile/src/lib/explore-mode.ts` (candidate fetch + scoring)
and `mobile/src/components/friends/friends-activity-view.tsx` (viewport pass).

**Where it renders.** The `Our Atlas` tab's map, when the top-left toggle is set to
`Explore`. Friends mode is unchanged and out of scope for this doc.

## Candidate set

Fetched once per change to the week slider or the category filter chip.

1. Upcoming events in the selected week window (`events.date` between
   `weekStart` and `weekEnd`) with non-null coordinates. `nyc_gov` rows without
   a neighborhood are excluded — they're typically uncategorizable and would
   render as bare category pins.
2. Exclude any event whose id appears in `event_interests` for the viewer,
   their direct friends, or friends-of-friends. Those events show up in
   Friends mode instead; Explore is about *what your network isn't already on*.
   Network user ids come from the existing `get_friend_and_fof_user_ids()`
   `SECURITY DEFINER` RPC.
3. If the category filter chip is active, drop candidates whose inferred
   category (`classifyEvent`) doesn't match.

## Score per candidate

The old For You algorithm heavily weighted social signals (direct friend
going +8, FOF going +3, etc). Those all evaluate to 0 by construction here —
step 2 removed every event with network activity. So the algorithm keeps only
the affinity + recency signals:

| Signal | Weight |
| --- | --- |
| Event's inferred category matches one the viewer has RSVP'd to before | +3 |
| Event's neighborhood matches one the viewer has RSVP'd to before | +2 |
| Event happens within the next 7 days | +1 |

**Cold start** (viewer has zero `event_interests` rows): skip scoring and
sort candidates chronologically. Better than an empty map.

**Warm:** sort by score desc, tiebreak by `date` asc.

## Viewport pass — the Google Maps density feel

Fires on each `onRegionChangeComplete` from `react-native-maps`, debounced
300ms so mid-pan updates don't churn.

1. Compute a bounding box from the current region's center ± half its lat/lng
   deltas.
2. Filter the cached scored candidates to those whose lat/lng lies inside
   the box.
3. Take the top **N = 30** (already sorted from the candidate step).

**Effect.** Zoom in → viewport shrinks → the top-30 slot fills with
lower-scored candidates local to that area (previously outranked citywide,
now surfaced locally). Zoom out → only the highest-scoring 30 across the
wider view survive. No filter controls, no polygon overlays — the map's
existing pan/zoom gestures *are* the filter.

## Search — the escape hatch

Tapping the magnifying-glass icon (top-right, Explore only) expands a text
input. Typed queries are debounced ~250ms (or sent immediately when the user
taps the keyboard's Search key), then applied as a title `ILIKE '%query%'`
at the Postgres query. While a search is active:

- **Network-exclusion is overridden.** If you type "yoga" and a friend is
  going to a yoga class, you still see it. Search means explicit intent.
- **Viewport-density is overridden.** Off-screen matches aren't hidden — the
  map zoom-to-fits the returned pins' bounding box (with 40% padding).
- **Week slider is overridden.** Search scans forward from today across the
  next 6 months, ignoring the slider position. The slider dims + shows a
  "Searching next 6 months" caption so it doesn't look broken. Rationale: a
  targeted query is a temporal question ("when's the next soccer?"), not a
  browsing-window question.
- **Sort switches to date asc, score as tiebreak.** For search intent,
  chronological order is more useful than affinity ranking.
- Category chips still apply (AND'd with the search).

Clearing (✕ button) drops the query and reverts to normal viewport-density
Explore. Search state resets automatically when leaving Explore mode.

## Not doing (deliberate)

- **Neighborhood polygons or a neighborhood picker** — replaced by the
  viewport-density approach.
- **Distance-from-home scoring** — no home location is stored in the schema.
- **Per-viewport re-fetching** — the candidate set is bounded (thousands, not
  millions) and each candidate is a small object, so caching the full scored
  array in component state and doing a bounding-box filter + slice is cheap.
  Re-fetch only when the week, category, or search query changes.
- **Full-text search / autocomplete / voice** — plain title ILIKE is fine at
  current scale; upgrade paths are noted but not built.
