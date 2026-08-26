# Our Atlas

NYC social event app — discover events, see what your friends and friends-of-friends are attending, meet up.

## Status

- **One universal Expo app** (`mobile/`) → iOS + Android (EAS Build) and **Web** (`expo export`).
- **Web is live** at https://event-planner-plum-chi.vercel.app (Expo Web build; the Next.js app was retired in the Phase 4 cutover, 2026-08-26).
- **Mobile**: not yet on TestFlight — see `docs/mobile-migration-progress.md` (Phase 5).
- `main` auto-deploys the web build to Vercel on push.

## Stack

- **App**: Expo Router + React Native + NativeWind (universal iOS/Android/Web) in `mobile/`
- **Database/Auth/Backend**: Supabase (Postgres + RLS + Storage + Edge Functions + pg_cron)
- **Web hosting**: Vercel builds the Expo Web export (see `vercel.json`)
- **Maps**: `react-native-maps` (native) / react-leaflet (web, `.web.tsx` splits)
- **Event sources**: NYC.gov, Ticketmaster, curated partners — synced by Supabase Edge Functions on pg_cron
- **Root** keeps only shared `lib/` used by `scripts/` + Vitest unit tests, `types/`, and `vercel.json`

## Setup

```bash
# Mobile / web app
cd mobile && npm install
npm run start          # or: npm run web / npm run ios / npm run android

# From repo root
npm run mobile         # Expo dev server (mobile/)
npm run mobile:web     # Expo web dev server
npm test               # Vitest unit tests (root lib/)
```

## Web build (same as Vercel)

```bash
cd mobile && npx expo export --platform web   # output: mobile/dist
```

## Docs

- `docs/stack.md` — stack + workflow
- `docs/mobile-migration.md` + `mobile-migration-progress.md` — the web→mobile migration (cutover done)
- `docs/mobile-migration-progress.md` — phase log
- `mobile/AGENTS.md` — Expo SDK notes for this repo
