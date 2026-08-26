# Turnout — Product Requirements Document

## Overview

Turnout is a social event discovery app for NYC. Core value: help people in their 20s-30s find out where their friends (and friends-of-friends) are going, and surface those events on a map so the *who* drives the *where*.

The app is not primarily an event aggregator — it is a social graph built around events. Event data is the content that makes the social graph legible.

---

## Problems addressed

- Hard to find relevant events in a city with too many options
- Hard to meet friends-of-friends, especially in a low-pressure, interest-based context
- Hard to coordinate event attendance with friends without excessive back-and-forth
- Dating apps require explicit intent; Turnout surfaces connection through shared presence

---

## Target users

People 20s–30s in NYC who want to know what their friends and extended network are doing this weekend, and discover events through social proof rather than algorithmic feeds.

---

## Tech stack

- **App:** universal Expo (Expo Router + React Native + NativeWind) → iOS + Android + Web (Next.js web retired in the 2026-08-26 cutover)
- **Database, auth, storage, backend:** Supabase (Postgres + RLS + Storage + Edge Functions + pg_cron)
- **Deployment:** Vercel (Expo Web build) + EAS (mobile)
- **Event sources:** NYC.gov Events API, Ticketmaster API, user-created events
- **Auth:** Google OAuth (primary), email/password fallback
- **Geocoding:** Nominatim (OpenStreetMap) — 1 req/sec, used at sync time only

---

## Navigation

**Friends** (landing) → **Network** → **Discover**

- **Friends:** Map of neighborhoods where friends have event activity + calendar toggle
- **Network:** Same map view, but showing friends-of-friends activity
- **Discover:** Browse/filter all events by neighborhood

---

## Core features

### 1. User profiles
- Name, bio, profile photo
- Visible to friends and friends-of-friends

### 2. Friend connections
- Add by email search or shareable invite link
- Friend requests with accept/decline

### 3. Friends map (landing page)
- Neighborhood bubble map: circle per neighborhood sized/colored by friend activity
- Green = friends going, orange = friends interested
- Weekly time slider (current week → ~2 months out)
- Click neighborhood → event list with which friends are going/interested
- Toggle between map and calendar views

### 4. Network (friends-of-friends)
- Same map structure as Friends, but shows FOF activity
- **FOF visibility is on by default** — no opt-in toggle required
- Mutual friend identity is **not shown** in the feed by default
- Mutual friend is **revealed only at convergence**: when both you and the FOF user mark the same event as Going/Interested
- Rationale: eliminates the "vouching tax" (connectors reluctant to expose their graph), creates serendipitous connection moments rather than a surveillance feed

### 5. Discover
- Browse upcoming events filtered by neighborhood
- Events shown only if they have a resolved neighborhood
- Mark any event as Going or Interested
- Friend activity shown on event cards (who's going)

### 6. Event interest states
- Two states: **Going** and **Interested**
- Per-user per-event, visible to friends and network

### 7. Event creation
- Users can create informal events (not on any external API)
- Same card/interest system as API-sourced events

### 8. Series
- A series is a named, repeating event concept (e.g. "Jazz Night at Bar X")
- Events optionally belong to at most one series; not all events are in a series
- Series have a `cadence` field (free-text, nullable): `null` = ad-hoc; otherwise e.g. "Every Tuesday evening"
- Series also carry `venue_name` and `cover_image_url` for a visual identity independent of individual events
- On event cards, series membership is shown as a link + cadence ("Happens every Tuesday" / "Happens ad-hoc")
- Rationale: repeat events are key to community-building; series surfaces recurring opportunities without fragmenting them from one-off events

---

## Event data pipeline

### Sources (live)
- **NYC.gov Events API** — city-sponsored events, parks, free outdoor events, cultural programs
- **Ticketmaster API** — major concerts and ticketed events; venue lat/lng captured directly from API response
- **User-created** — informal events posted by users

### Geocoding pipeline
- Ticketmaster: lat/lng available in API → Nominatim reverse geocode → neighborhood
- NYC.gov: no lat/lng in API → Nominatim forward geocode on address string → lat/lng + neighborhood
- Events without a resolvable neighborhood are stored but not surfaced in the app
- Geocoding runs at sync time; in-memory venue cache prevents duplicate Nominatim calls per run

### Neighborhoods
28 approved neighborhoods (no events outside this list are shown):

**Manhattan:** Financial District, Tribeca, SoHo, NoHo, Nolita, Lower East Side, East Village, West Village, Greenwich Village, Chelsea, Flatiron District, Gramercy, Murray Hill, Hell's Kitchen, Midtown, Upper East Side, Upper West Side, Harlem, East Harlem, Washington Heights

**Brooklyn:** Williamsburg, Bushwick, DUMBO, Greenpoint, Park Slope, Bedford-Stuyvesant

**Queens:** Astoria, Long Island City

---

## Data model

### users
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| email | text | unique |
| name | text | |
| bio | text | nullable |
| profile_photo_url | text | nullable |
| created_at | timestamptz | |

### series
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| name | text | |
| description | text | nullable |
| cadence | text | nullable; null = ad-hoc; free-text e.g. "Every Tuesday evening" |
| venue_name | text | nullable; home venue for the series |
| cover_image_url | text | nullable |
| created_by | uuid | FK → users, nullable |
| created_at | timestamptz | |

### events
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| title | text | |
| description | text | nullable |
| date | timestamptz | |
| venue_name | text | |
| borough | text | nullable, legacy |
| neighborhood | text | nullable, from 28-neighborhood list |
| latitude | float | nullable |
| longitude | float | nullable |
| cover_image_url | text | nullable |
| external_url | text | nullable |
| source | enum | 'nyc_gov', 'ticketmaster', 'user_created' |
| external_id | text | nullable, for dedup |
| series_id | uuid | FK → series, nullable; at most one series per event |
| created_by | uuid | FK → users, nullable |
| created_at | timestamptz | |

### event_interests
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK → users |
| event_id | uuid | FK → events |
| status | enum | 'going' or 'interested' |
| created_at | timestamptz | |
| | | unique (user_id, event_id) |

### friendships
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| requester_id | uuid | FK → users |
| addressee_id | uuid | FK → users |
| status | enum | 'pending' or 'accepted' |
| created_at | timestamptz | |

### fof_allowlist _(being deprecated)_
Previously used for the opt-in Share toggle mechanic. FOF visibility is now on by default; this table will be removed once the Network page is updated to remove the toggle.

---

## Non-goals (MVP)

- No messaging
- No mobile app
- No push notifications
- No algorithmic friend suggestions
- No swiping or profile browsing outside event context
- No GPS/radius-based filtering (neighborhood only)

---

## Open questions

- Onboarding flow for the convergence reveal — how explicitly should we explain the FOF visibility model upfront?
- Whether to show the mutual friend's name (not just existence) at convergence, or keep it anonymous
- Notification strategy for convergence moments ("you and [FOF name] are both going to X")
- Resident Advisor / Songkick integration for v2 (nightlife, concerts)
- Mobile app (React Native / Expo) for v2

---

## Status

Active development. Core features built: auth, profiles, friend connections, event discovery, Discover page (neighborhood + venue filters), Friends map view with time slider, Network (FOF) feed, series data model. Series detail page is a placeholder. In progress: series detail page, removing Share toggle in favor of default FOF visibility, Network map view.

*Last updated: May 2026*
