# Explore page — ranking algorithms

Two algorithms shape what a user sees on `/explore`. Both live in
`app/(protected)/explore/page.tsx`; this doc explains the intent so the code
stays readable without inline explanation.

## 1. "For You" section (hero row above the shelves)

**When it renders.** Only on the default view — no `timeRange`, no
neighborhood/venue/source filter, no `My Events` or `Friends` source override.
The section is hidden if no candidate event scores above 0. Capped at the top 5.

**Excluded candidates.** Events the user has already RSVP'd to (going or
interested). Those aren't "for you" anymore.

**Score = social + affinity + recency**, computed per upcoming event in the
already-fetched page window:

| Signal | Weight |
| --- | --- |
| Direct friend going | +8 |
| Direct friend interested | +2 |
| Friend-of-friend going | +3 |
| Friend-of-friend interested | +1 |
| Inferred category matches a category I've engaged with before | +3 |
| Event's neighborhood matches one I've engaged with before | +2 |
| Event happens within next 7 days | +1 |

**Affinity source.** All of my `event_interests` rows, any status, any date —
each contributes its event's inferred category (via `classifyEvent`) and
neighborhood to the affinity sets. "Engaged with" = either `going` or
`interested`; both count equally because both are volitional acts.

**Why these weights.** Social is dominant because a friend actually going is
the strongest predictor of a good time. FOF is a weaker but real signal
(shared context via mutuals). Category and neighborhood are tie-breakers for
the "cold" case where no friend has RSVP'd yet. Recency is a small nudge so
this-week events beat identically-scored next-week events.

**Data cost.** Two extra queries when the section renders: FOF interests on
the current-page events (admin client, RLS-restricted otherwise) and my
all-time interests joined to their events. Both run in parallel with each
other and skip entirely when the section is hidden.

## 2. Within-section signal-first sort

**Applied to.** Every time-based shelf (This Week / This Weekend / Next Week /
Later).

**Score = `directFriendGoing * 3 + directFriendInterested`**, using the direct
friend activity map already fetched to render friend avatars on cards. FOF is
deliberately excluded here — the section cards show *direct-friend* avatars,
so ranking should match what the user visually attributes the sort to.

**Tiebreak.** `Array.prototype.sort` is stable in modern JS, and the input is
already date-sorted from the Supabase query, so ties resolve chronologically.

**Why not the full For You score.** Within-section sort is a cheap re-rank
using data that's already on hand; For You is a curated hero row that pays
for extra queries. Keeping the two scores distinct means the shelves stay
predictable (chronology mostly wins) while For You can be more opinionated.
