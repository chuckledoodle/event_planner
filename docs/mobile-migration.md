# Mobile Migration Plan

Migration from Next.js + Vercel web app → universal Expo (iOS + Android + Web) with Supabase-only backend.

**Status:** planning. Not started.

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

## What's gone (vs. current Next.js app)

- Server Components, Server Actions, `revalidatePath`/`revalidateTag`
- Middleware (`proxy.ts`) — replaced by client `<AuthGate>`
- Route Handlers (`app/api/*`) — replaced by Edge Functions
- Cookie-based sessions (mobile only; web keeps cookies for `localStorage`-style behavior via Supabase browser client)
- `next/image` optimization pipeline
- SSR (web becomes a client SPA)

## What survives

- Supabase schema + RLS policies (extended, not rewritten)
- Business logic in `lib/` (`friend-graph.ts`, `time-ranges.ts`, `neighborhoods.ts`, `event-categories.ts`)
- Types (`types/database.ts`)
- Migrations in `supabase/migrations/`
- Vercel account + custom domain (repurposed for static hosting)

## Migration phases

### Phase 0 — RLS audit (3–5 days)
Security perimeter shifts to RLS entirely once client hits Supabase directly.
- Review every table's SELECT / INSERT / UPDATE / DELETE policies
- Add missing `with check` clauses on INSERT policies
- Tighten anything that assumed server-side validation

### Phase 1 — Backend extraction (2–3 weeks)
- Set up Supabase CLI + Edge Functions locally
- Port `scripts/sync-ticketmaster` → `supabase/functions/sync-ticketmaster/`
- Port `scripts/sync-nyc-gov` → `supabase/functions/sync-nyc-events/`
- Port avatar upload → `supabase/functions/upload-avatar/`
- Port `getFriendAndFofUserIds` → Postgres function `get_friend_and_fof_ids`
- Wire pg_cron to trigger sync functions (same 8am UTC schedule)
- Validate parity for 2 days, then remove crons from `vercel.json`

### Phase 2 — Expo scaffolding (1 week)
- Scaffold Expo Router in the same repo (coexists with Next.js during migration)
- Configure NativeWind, `expo-image`, `react-native-maps`, EAS
- Supabase client using `expo-secure-store` (native) / `localStorage` (web)
- Ship one hello-world screen to phone + emulator + web

### Phase 3 — Screens rebuild (4–6 weeks)
Order (lowest risk → highest):
1. Auth flow (login + PKCE deep link)
2. Profile
3. Onboarding
4. My Plans
5. Friends list
6. Event detail
7. Explore
8. Friends map

### Phase 4 — Cutover (1 week)
- Point web domain at Expo Web deployment
- Delete Next.js code: `app/` pages, `proxy.ts`, `next.config.ts`, `lib/supabase/{server,admin}.ts`, cron block in `vercel.json`
- Update `docs/stack.md`

### Phase 5 — Ship mobile (1–2 weeks)
- Apple Developer ($99/yr) + Google Play Console ($25 one-time)
- App Store Connect + Play Console listings, screenshots, privacy manifest
- TestFlight for friend feedback → iterate → App Store + Play Store

**Total: ~10–14 weeks part-time**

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
- **App Store 4.2 rejection** — Apple sometimes rejects apps that don't feel sufficiently native. Push notifications + one native affordance (share sheet, camera integration) defuses this.

## Not doing

- Monorepo tooling (Turborepo etc.) — revisit if duplication becomes painful
- Tamagui — sticking with NativeWind for familiarity
- Keeping Next.js as a backend — going Supabase-only
- Live Updates via Ionic Appflow — EAS Update is included with Expo
