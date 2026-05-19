# event_planner — Product Requirements Document

## Overview

event_planner is a web application that serves as a social layer on top of events. The core value proposition is helping friends in big cities discover events and coordinate attendance together, while also enabling connections between friends-of-friends through shared event interests.

The app is not primarily an event aggregator — it is a social graph built around events. The event data (sourced from external APIs and user-created listings) is the content that makes the social features meaningful.

---

## Problems being addressed (not in order of importance)

- Difficult to find events in a place like NYC that has so many
- Difficult to meet friends of friends, especially those with common interests
- Difficult to connect friends from different circles, especially in a dating context
- Annoying to use dating apps that revolve around constantly swiping and messaging people you don't know at all
- Unnecessary friction when organizing activities to do with friends / events to attend with friends. Takes more time than it should to align calendars and figure out what to do.
---

## Target users

People in their 20s and 30s living in big cities (initially NYC) who:
- Want to coordinate attending events with their existing friend group
- Have a hard time keeping track of what's happening around them
- Are open to meeting friends-of-friends in a low-pressure, interest-based context

---

## Tech stack

- **Frontend/backend:** Next.js (web only for MVP)
- **Database, auth, real-time, storage:** Supabase
- **Deployment:** Vercel
- **Event data:** NYC.gov Events API + user-created events (additional sources TBD)
- **Authentication:** Google OAuth (primary), email/password fallback via Supabase Auth

---

## Core features

### 1. User profiles
- Short bio (text)
- One profile photo
- Visible to friends (full) and friends-of-friends (full, but profile is intentionally bare-bones)

### 2. Friend connections
- Add friends via email search
- Invite new users via shareable invite link
- No phone contacts import (web limitation)

### 3. Friend mode
- View a shared feed of events your friends have marked as "Going" or "Interested"
- See which friends are interested in a given event
- The social coordination layer — helps friends discover what each other are doing

### 4. Discover mode
- Browse events in NYC filtered by neighborhood
- Events sourced from NYC.gov API + user-created events
- Filtered by NYC borough (no GPS/radius for MVP)
- Mark any event as "Going" or "Interested"

### 5. Friend-of-friend mode ("dating mode")
- See events that friends-of-friends are interested in
- Advertise your own event interest to friends-of-friends
- **Allowlist mechanic:** each of your friends must individually opt in to make you visible to their network. Your visibility is controlled by your friends, not by you.
- Friend-of-friend sees your full profile (bare-bones by design)
- No messaging — connection is purely through shared event interest

### 6. Event interest states
- Two states only: **"Going"** and **"Interested"**
- Applied per-user per-event
- Visible to friends and (with allowlist) friends-of-friends

---

## Event data

### NYC.gov Events API
- Primary source for external events
- Covers city-sponsored events: parks programs, free outdoor events, community
  festivals, cultural events, recreational activities across all 5 boroughs
- Filtered by borough
- Fields used: name, description, date/time, venue, borough, URL, cover image

### User-created events
- Users can post their own events (informal hangouts, things not on NYC.gov)
- Same data structure as API-sourced events in the app
- Stored in Supabase

### Additional sources under consideration
- Ticketmaster (major concerts) — v2
- Songkick (concerts + touring artists) — v2
- Resident Advisor (nightlife) — v2
- Meetup — v2 (access requires Pro subscription + approval)

---

## Location

- Neighborhood-based filtering only (no GPS/radius)
- Predefined list of NYC neighborhoods
- Events tagged to a neighborhood at creation/import
- Users can filter Discover mode by neighborhood

---

## Friend-of-friend allowlist mechanic

This is a key privacy and trust feature:

- If User A and User B are friends, **User B must explicitly opt in** before User A becomes visible to User B's other connections
- User A does not control their own visibility into the friend-of-friend layer — their friends do
- This is opt-in (not opt-out) — conservative by default
- Rationale: trust-based design, reduces unwanted contact, differentiator vs. dating apps

---

## Authentication

- Google OAuth — primary login method
- Email/password — fallback via Supabase Auth
- No Apple login for MVP (required if iOS app is built later)

---

## Non-goals (MVP)

- No messaging of any kind
- No mobile app (web only)
- No major concert data (Ticketmaster)
- No nightlife/club event data (Resident Advisor)
- No Meetup integration
- No GPS-based location (neighborhood filter only)
- No push notifications
- No algorithmic friend suggestions
- Not a dating app — no swiping, no profile browsing outside event context

---

## Success criteria (MVP)

A working web app that can be shown to friends where:
- Friends can sign up via Google login
- Users can browse real NYC events (NYC.gov data)
- Users can mark events as Going or Interested
- Users can see what events their friends are interested in
- The friend-of-friend connection mechanic is demonstrable
- Users can create their own events

---

## Build order (recommended)

1. Project setup — Next.js + Supabase initialized, environment variables, Vercel deployment
2. Authentication — Google OAuth + email/password, user session handling
3. User profiles — bio, profile photo upload (Supabase storage)
4. Friend connections — email search, friend requests, shareable invite link
5. Event data layer — NYC.gov API integration + user-created events, borough filtering
6. Discover mode — browse and filter events, mark Going/Interested
7. Friend mode — feed of friends' event interests
8. Friend-of-friend mode — allowlist mechanic, visibility into friends-of-friends' interests

---

## Data model

### users
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| email | string | unique |
| name | string | |
| bio | text | nullable |
| profile_photo_url | string | nullable |
| created_at | timestamp | |

### events
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| title | string | |
| description | text | |
| date | timestamp | |
| venue_name | string | |
| neighborhood | string | from predefined NYC list |
| cover_image_url | string | nullable |
| external_url | string | nullable |
| source | text | e.g. 'nyc_gov', 'user_created' |
| external_id | string | nullable, for deduplication |
| created_by | uuid | FK → users, nullable |
| created_at | timestamp | |

### event_interests
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK → users |
| event_id | uuid | FK → events |
| status | enum | 'going' or 'interested' |
| created_at | timestamp | |
| | | unique (user_id, event_id) |

### friendships
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| requester_id | uuid | FK → users |
| addressee_id | uuid | FK → users |
| status | enum | 'pending' or 'accepted' |
| created_at | timestamp | |

### fof_allowlist
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| granting_user_id | uuid | FK → users — the friend doing the granting |
| visible_user_id | uuid | FK → users — the friend being made visible |
| created_at | timestamp | |
| | | unique (granting_user_id, visible_user_id) |

---

## Open questions / future decisions

- App name (placeholder: event_planner)
- Exact NYC neighborhood list to use
- Whether to show friend interest as count ("3 friends going") or names/photos or both
- Notification strategy for v2 (e.g. "your friend is also interested in this event")
- Ticketmaster and Resident Advisor integration for v2
- Mobile app (React Native / Expo) for v2

---

## Environment variables needed

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NYC_GOV_API_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

---

*Last updated: May 2026*
*Status: Pre-development — planning phase*
