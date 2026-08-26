# Mobile Migration Plan

Migration from Next.js + Vercel web app → universal Expo (iOS + Android + Web) with Supabase-only backend.

**Status:** ✅ web cutover complete (2026-08-26) — web now serves the Expo Web build; Next.js deleted. Mobile not yet on TestFlight (Phase 5). Live progress log → [`mobile-migration-progress.md`](mobile-migration-progress.md). (Plan below kept as the historical record.)

## Goal

Ship a mobile-first app that also renders on web from a single codebase. Web version initially identical to mobile.

## Target architecture

```
atlas repo (evolves event_planner in place)
├── Expo Router app                → iOS + Android via EAS Build
│                                  → Web static bundle on Vercel
└── supabase/
    ├── migrations/                → schema + RLS
    ├── functions/                 → Deno Edge Functions
    │   ├── sync-ticketmaster/
    │   ├── sync-nyc-events/
    │   └── upload-avatar/
    └── (pg_cron in migrations)    → triggers Edge Functions
```

Client (mobile + web) talks directly to Supabase for RLS-covered operations. Edge Functions handle external API calls, admin-privileged ops, and scheduled work.

## Stack decisions

| Concern | Choice | Notes |
|---|---|---|
| Universal styling | NativeWind | Tailwind syntax across RN + web |
| Frontend framework | Expo + Expo Router | File-based routing on all 3 targets |
| Backend | Supabase-only | RLS + Edge Functions + Postgres functions + pg_cron |
| Cron runtime | Supabase pg_cron | Replaces Vercel crons |
| Repo structure | Single repo | No monorepo tooling |
| Mobile builds | EAS Build | + EAS Update for OTA JS-only updates |
| Web hosting | Vercel (static only) | Just hosts Expo Web output |
| Auth (mobile) | Supabase PKCE + `expo-secure-store` | Deep-link callback |
| Auth (web) | Standard Supabase browser client | `localStorage` |
| Maps (native) | `react-native-maps` | |
| Maps (web) | Leaflet (keep) | Split via `.native.tsx` / `.web.tsx` |
| Images | `expo-image` | Replaces `next/image` |
| Image transforms | Supabase Storage transforms | Replaces Vercel image optimizer |
| Data fetching | React Query (TBD) | Or SWR — pick during Phase 2 |
| Type generation | `supabase gen types typescript` | Auto-generated, committed to repo |
| Crash reporting | Sentry (unified web + native) | Set up in Phase 2 |
| Analytics | PostHog (TBD) | Set up in Phase 2 |

## What's gone (vs. current Next.js app)

- Server Components, Server Actions, `revalidatePath`/`revalidateTag`
- Middleware (`proxy.ts`) — replaced by client `<AuthGate>`
- Route Handlers (`app/api/*`) — replaced by Edge Functions
- Cookie-based sessions (mobile only; web keeps cookies via Supabase browser client)
- `next/image` optimization pipeline
- SSR (web becomes a client SPA)
- Playwright E2E suite (web browser flows — mostly moot; replace with Maestro/Detox for mobile)

## What survives

- Supabase schema + RLS policies (extended, not rewritten)
- Business logic in `lib/` (`friend-graph.ts`, `time-ranges.ts`, `neighborhoods.ts`, `event-categories.ts`)
- Types (`types/database.ts`)
- Migrations in `supabase/migrations/`
- Vitest unit tests for pure `lib/` code
- Vercel account + custom domain (repurposed for static hosting)

## Pre-migration housekeeping

Do these before Phase 0 to avoid rebase pain and env-var confusion later.

- **Resolve open feature branches**: `atlas-rebrand`, `feat/event-add-ux`, `feature/map-redesign-pins`, `feature/social-graph-plumbing-and-map-address`. Merge to `main` or abandon before starting — 3 months of divergence otherwise.
- **Env var rename**: current `NEXT_PUBLIC_*` vars become `EXPO_PUBLIC_*`. Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `TICKETMASTER_API_KEY`, `MAPBOX_TOKEN`, `CRON_SECRET`) move to Supabase Edge Function secrets, never to client bundle.
- **Feature freeze decision**: choose whether to keep shipping web features during migration or freeze to bugfixes only. Non-critical features shipped during migration = double work later.

## Migration phases

### Phase 0 — RLS audit (3–5 days)
Security perimeter shifts to RLS entirely once client hits Supabase directly.
- Review every table's SELECT / INSERT / UPDATE / DELETE policies
- Add missing `with check` clauses on INSERT policies
- Tighten anything that assumed server-side validation

**Status:** findings enumerated in [`docs/rls-audit.md`](rls-audit.md). 4 Critical + 4 Medium issues identified. Fix migration not yet drafted.

### Phase 0.5 — Prototype week (1 week)
Sanity-check the stack before committing 10+ weeks.
- Scaffold Expo Router + NativeWind + EAS in a throwaway branch
- Build ONE screen (login + profile) end-to-end on phone + emulator + web
- Verify: NativeWind translates existing Tailwind classes cleanly, PKCE deep-link works on device, EAS Build succeeds, hot reload feels fast
- **If any of this feels painful, stop and reconsider the stack.** Cheap exit point.

### Phase 1 — Backend extraction (2–3 weeks)
- Set up Supabase CLI + Edge Functions locally
- Port `scripts/sync-ticketmaster` → `supabase/functions/sync-ticketmaster/`
- Port `scripts/sync-nyc-gov` → `supabase/functions/sync-nyc-events/`
- ~~Port avatar upload → Edge Function~~ — dropped: Phase 0's storage RLS lets the regular client upload safely; server action refactored to drop admin, bucket enforces size/MIME.
- Port `getFriendAndFofUserIds` → Postgres function `get_friend_and_fof_ids`
- Wire pg_cron to trigger sync functions (same 8am UTC schedule)
- Validate parity for 2 days, then remove crons from `vercel.json`

### Phase 2 — Expo scaffolding (1 week)
- Scaffold Expo Router in the same repo (coexists with Next.js during migration)
- Configure NativeWind, `expo-image`, `react-native-maps`, EAS
- Supabase client using `expo-secure-store` (native) / `localStorage` (web)
- Install Sentry + PostHog SDKs
- Ship one hello-world screen to phone + emulator + web

### Phase 3 — Screens rebuild (4–6 weeks)
V1 scope: 6 core screens only (see "Scope constraints" below).
Order (lowest risk → highest):
1. Auth flow (login + PKCE deep link + Sign in with Apple on iOS)
2. Profile (+ account deletion flow)
3. Onboarding
4. My Plans
5. Friends list
6. Event detail
7. Explore
8. Friends map

**Ship to TestFlight after screen 3 or 4** — don't wait for Phase 5 to get user feedback.

### Phase 4 — Cutover (1 week)
- Point web domain at Expo Web deployment
- Delete Next.js code: `app/` pages, `proxy.ts`, `next.config.ts`, `lib/supabase/{server,admin}.ts`, cron block in `vercel.json`
- Update `docs/stack.md`

### Phase 5 — Ship mobile (1–2 weeks)
- Reserve bundle ID + app name on both stores (do earlier if possible)
- App Store Connect + Play Console listings, screenshots
- iOS privacy manifest (`PrivacyInfo.xcprivacy`), Play data safety form
- Universal Links / App Links domain association files
- TestFlight → App Store + Play Store

**Total: ~11–15 weeks part-time** (adds Phase 0.5)

## App Store requirements

Non-negotiable requirements that shape design:

- **Sign in with Apple** required if you offer any third-party sign-in (like Google). Design the auth screen with both from the start.
- **In-app account deletion** required (Apple 5.1.1(v), since 2022). Design the flow in Phase 3 with the Profile screen.
- **Privacy manifest** (`PrivacyInfo.xcprivacy`) required since 2024. Enumerates data collection + "required reason APIs." Expo scaffolds most of it; you fill in specifics.
- **Play Store data safety form** — Google equivalent. Both stores enforce; misrepresentation gets apps pulled.
- **Universal Links (iOS) / App Links (Android)** for deep linking — requires hosting `apple-app-site-association` and `.well-known/assetlinks.json` at your web domain. Set up DNS + files early.

## App identity

Reserve early to avoid getting blocked:

- **Bundle ID**: e.g. `com.chuckgerard.atlas`. Reserve on both stores as soon as accounts are set up.
- **App name**: "Our Atlas" (subtitle: "Together in the City") — reserve on App Store Connect before submission (holds the name).
- **Repo rename**: consider renaming `event_planner` → `atlas` for consistency. Not urgent but reduces confusion.

## Env var strategy

| Category | Where | Example |
|---|---|---|
| Public (baked into client bundle) | `.env.local` as `EXPO_PUBLIC_*` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_MAPBOX_TOKEN` |
| Secret (never in client) | Supabase Edge Function secrets | `TICKETMASTER_API_KEY`, `NYC_GOV_APP_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` |
| CI / build-time | EAS + Vercel dashboards | Any needed at build time only |

Never prefix a secret with `EXPO_PUBLIC_` — it will end up in the shipped bundle.

## Testing strategy

- **Vitest** → keep for `lib/` unit tests (pure logic)
- **Playwright** → mostly delete after cutover; the browser flows it tests won't exist
- **Mobile E2E** → add Maestro (declarative, easier) or Detox (more powerful) in Phase 3
- **Edge Function tests** → local dev with `supabase functions serve` + plain HTTP tests

## Push notification triggers (design early)

Motivating feature for going native. Plan the trigger points now to inform schema:

- New friend request received
- Friend request accepted
- Friend RSVP'd going/interested to an event you're going to
- Friend RSVP'd going/interested to an event nearby
- Event you RSVP'd to updated (time, location)

Adds two tables to design: `notification_tokens` (device token per user) and `notification_preferences` (per-user opt-in per notification type).

## Realtime opportunities

Supabase Realtime becomes viable (was blocked by SSR-heavy architecture). Candidates:
- Live friend activity feed
- Live RSVP counts on event detail
- Live pins on friends map
- Live friend request badge in nav

Not required for v1 but low-hanging fruit post-launch.

## Cost budget

| Item | Cost |
|---|---|
| Apple Developer Program | $99/yr |
| Google Play Console | $25 one-time |
| Supabase (Free → Pro if you outgrow) | $0 → $25/mo |
| Vercel (static hosting) | $0 (hobby tier) |
| EAS Build | $0 (30/mo free) → $19/mo Priority |
| EAS Update (OTA) | $0 (10K MAU included) |
| Sentry | $0 (free tier) |
| Firebase (FCM) | $0 (MVP scale) |
| **Total (MVP)** | **~$8–50/mo** |

## Ongoing after ship

- Feature work: universal Expo code (all 3 targets)
- Bug fixes (JS-only): `eas update` → live in minutes on installed apps
- Bug fixes (native): `eas build` → store review 1–3 days
- Backend: Supabase migrations + Edge Function deploys

## Key risks

- **Deno/Edge Functions learning curve** — new runtime, no npm. Budget extra time in Phase 1.
- **RLS gaps** — a missed policy is a security hole. Phase 0 is non-negotiable.
- **Version fragmentation** — installed app users on v1 will hit a v2 schema. Design schema changes to be backward-compatible or gate features by app version.
- **`getFriendAndFofUserIds` correctness** — porting graph traversal to SQL is easy to get subtly wrong. Add tests before switching over.
- **App Store 4.2 rejection** — Apple rejects apps that don't feel sufficiently native. Push notifications + one native affordance (share sheet, camera) defuses this.
- **App Store 5.1.1(v) rejection** — missing account deletion flow. Design in Phase 3.
- **Env var leakage** — `EXPO_PUBLIC_*` prefix ships to client bundle. Auditing before Phase 5 is required.
- **Bundle ID / app name squatted** — someone else takes `com.atlas.app` before you reserve. Reserve immediately after account setup.

## Scope constraints for v1

Do NOT try to port everything. Mobile v1 = 6 screens:
- login, explore, friends, my-plans, event detail, profile

Cut for v1 (add later if needed): about, chart, history, invite (deep-link only, no dedicated screen), series, friends-list (merge with friends).

## Not doing

- Monorepo tooling (Turborepo etc.) — revisit if duplication becomes painful
- Tamagui — sticking with NativeWind for familiarity
- Keeping Next.js as a backend — going Supabase-only
- Live Updates via Ionic Appflow — EAS Update is included with Expo
- Pixel-perfect port of web UI — redesign screens for touch/mobile patterns
- All 13 current screens — v1 ships 6 core ones
