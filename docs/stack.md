# Stack & Workflow

## Framework
- **Universal Expo app in `mobile/`** (Expo Router + React Native + NativeWind) is the product on **all three targets** — iOS + Android (EAS Build) and **Web** (`expo export --platform web`).
- **The web app is the Expo Web build**, served at `event-planner-plum-chi.vercel.app` (Next.js was removed in the Phase 4 cutover, 2026-08-26; see `docs/mobile-migration-progress.md`).
- Web-specific splits live in `.web.tsx` files (e.g. `event-pin-map.web.tsx` = react-leaflet, `web-nav-bar.web.tsx` = top nav). Native uses `react-native-maps` / `NativeTabs`.
- Repo root now holds only: `mobile/`, `supabase/`, shared `lib/{event-categories,calendar-utils,venues}.ts` + `types/` used by `scripts/` and Vitest unit tests, and `vercel.json` (the Expo Web build config).
- TypeScript strict, `resolveJsonModule: true`

## Backend
- Supabase (Postgres + Auth + Storage)
  - Server: `@supabase/ssr`
  - Client: `@supabase/supabase-js`
  - Admin (bypasses RLS): `lib/supabase/admin.ts`, uses service role key
- Two projects:
  - dev: `ikakeopprtfcvoyyxxkn`
  - prod: `pctwlpxzqyyxwqearegz` (aka `atlas_prod`)
- Migrations in `supabase/migrations/`

## External APIs
- Ticketmaster Discovery API (events)
- NYC.gov Calendar API (events)
- Mapbox Geocoding v6 (forward geocode only)
- Google OAuth (sign-in; separate OAuth client per env)
- NYC NTA polygon data is bundled offline at `lib/data/nyc-neighborhoods.json` (no runtime call)

## UI libs
- Leaflet + react-leaflet (`components/friends/neighborhood-map.tsx`)
- `point-in-polygon` for offline neighborhood lookup

## Testing
- Vitest (root, pure `lib/` logic): `npm run test` / `npm run test:watch`
- Mobile: `cd mobile && npx tsc --noEmit` (+ `expo lint`)
- (Playwright e2e was removed with the Next.js app in the Phase 4 cutover.)

## Deployment (Vercel)
- Main branch → auto-deploy to Production
- Any other branch/PR → Preview deploy
- Prod URL: `event-planner-plum-chi.vercel.app`
- Crons defined in `vercel.json`, run 8am UTC daily:
  - `/api/cron/sync-nyc-gov-events`
  - `/api/cron/sync-ticketmaster-events`
  - Both auth-check `Authorization: Bearer $CRON_SECRET`

## Env var scoping
| Var | Local `.env.local` | Vercel Preview | Vercel Production |
|---|---|---|---|
| Supabase (URL, anon, service_role) | dev values | dev values | prod values |
| Ticketmaster / NYC.gov / Mapbox / CRON_SECRET | shared | shared | shared |
| TEST_USER_* | local only | — | — |

Gotcha: `vercel env pull` returns `[SENSITIVE]` for any var marked encrypted in Vercel. To get real prod Supabase keys programmatically, use `supabase projects api-keys --project-ref <ref> --output json` (works for anon + service_role). Prod URL is derivable: `https://<project-ref>.supabase.co`.

## Common commands
```
npm run mobile                    # Expo dev server (mobile/) — iOS/Android/Web
npm run mobile:web                # Expo web dev server
cd mobile && npx expo export --platform web   # Build the web app (same as Vercel does)
npm run test                      # Vitest unit tests (root lib/)
npm run backfill:categories       # tsx script (still uses root lib/)
supabase db push                  # Apply migrations to currently-linked project
supabase link --project-ref <ref> # Switch dev <-> prod
vercel env ls                     # Inspect Vercel env vars
vercel logs <deployment-url>      # Live logs
```

## Migration workflow
1. Write SQL in `supabase/migrations/<timestamp>_name.sql`
2. `supabase link --project-ref ikakeopprtfcvoyyxxkn` (dev)
3. `supabase db push` — verify
4. `supabase link --project-ref pctwlpxzqyyxwqearegz` (prod)
5. `supabase db push`
6. Commit migration file

## Deploy workflow
- Commit + `git push origin main` triggers Vercel prod build (~1–2 min)
- Env var changes require redeploy: `vercel redeploy <prod-url>` or push any commit
- Manual cron trigger (test mode):
  ```
  curl -H "Authorization: Bearer $CRON_SECRET" \
    "https://event-planner-plum-chi.vercel.app/api/cron/sync-ticketmaster-events?test=true"
  ```

## Known conventions
- Types over interfaces
- Smaller components over larger
- Avatar uploads use admin client via server action
- Docs kept terse — see `CLAUDE.md`
