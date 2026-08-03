# Stack & Workflow

## Framework
- Next.js 16 (App Router) + React 19
- TypeScript strict, `resolveJsonModule: true`
- Tailwind CSS 4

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
- Vitest: `npm run test` / `npm run test:watch`
- Playwright e2e: `npm run test:e2e` / `npm run test:e2e:ui`
- Seed dev DB: `npm run seed` / `npm run teardown`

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
npm run dev                       # Next.js dev server on :3000
npm run build                     # Prod build
npm run lint                      # eslint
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
