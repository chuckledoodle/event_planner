# Stack & Workflow

## Framework
- **Universal Expo app in `mobile/`** (Expo Router + React Native + NativeWind) is the product on **all three targets** — iOS + Android (EAS Build) and **Web** (`expo export --platform web`).
- **The web app is the Expo Web build**, served at `event-planner-plum-chi.vercel.app` (Next.js was removed in the Phase 4 cutover, 2026-08-26; see `docs/mobile-migration-progress.md`).
- Web-specific splits live in `.web.tsx` files (e.g. `event-pin-map.web.tsx` = react-leaflet, `web-nav-bar.web.tsx` = top nav). Native uses `react-native-maps` / `NativeTabs`.
- Repo root now holds only: `mobile/`, `supabase/`, shared `lib/{event-categories,calendar-utils,venues}.ts` + `types/` used by `scripts/` and Vitest unit tests, and `vercel.json` (the Expo Web build config).
- TypeScript strict, `resolveJsonModule: true`

## Backend
- Supabase (Postgres + Auth + Storage + Edge Functions + pg_cron)
  - Client (`@supabase/supabase-js`): `mobile/src/lib/supabase.ts` (SecureStore on native, localStorage on web; PKCE + `detectSessionInUrl` for web OAuth)
  - Admin (bypasses RLS): service-role key, used only inside Edge Functions
  - `public.upcoming_events` (view, `date >= now()`, security_invoker) is the one definition of "upcoming": screens that show plans embed/read it; History + closeness read `events`. The RSVP write policy uses the same predicate.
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

## Maps / UI
- Native: `react-native-maps`; Web: `leaflet` + `react-leaflet` (platform-split `event-pin-map.web.tsx` etc.)
- NativeWind (Tailwind syntax) for styling across all targets

## Testing
- Vitest (root, pure `lib/` logic): `npm run test` / `npm run test:watch`
- Mobile: `cd mobile && npx tsc --noEmit` (+ `expo lint`)
- (Playwright e2e was removed with the Next.js app in the Phase 4 cutover.)

## Deployment (Vercel)
- Main branch → auto-deploy to Production; other branches/PRs → Preview.
- Prod URL: `event-planner-plum-chi.vercel.app` (project `event-planner`).
- `vercel.json` builds the **Expo Web** export: `installCommand` + `buildCommand` `cd mobile && expo export --platform web`, `outputDirectory: mobile/dist`, `cleanUrls`, and `/.well-known/*` rewrites for Universal/App Links.
- **Build-time env remap (important):** the build sets `EXPO_PUBLIC_SUPABASE_URL/ANON_KEY` from the project's existing `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY`. **Do not delete those `NEXT_PUBLIC_*` Vercel vars** — the web build reads them. (Other legacy Vercel vars — `CRON_SECRET`, `TICKETMASTER_API_KEY`, etc. — are now unused by the web build; cron/sync runs on Supabase pg_cron + Edge Functions.)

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
2. Dev stays linked (`ikakeopprtfcvoyyxxkn`): `supabase db push` — verify
3. Commit, PR, merge
4. Prod, only when Chuck says "prod": `bash scripts/prod/apply-migration.sh supabase/migrations/<file>.sql`
   (Management API; never `supabase link` to prod). Edge functions: `supabase functions deploy <fn> --project-ref pctwlpxzqyyxwqearegz`, one per call.

## Prod ops scripts (`scripts/prod/`)
Management API + pg_net, token from `.env.local`; see `_lib.sh`. Run from the repo root.
- `run-crons-once.sh` — one pass of the paused syncs (TM, NYC.gov, NY Cares, seeded, curated fan-out incl. NYPL chunks), then drains the LLM queue. ~10 min. `SKIP_DRAIN=1` to stop after the syncs.
- `purge-1-count-backup.sh` then `purge-2-delete.sh` — the purge cron by hand (failed_permanent > 30 days). Step 1 counts + backs up to `scripts/prod/backups/` (gitignored); step 2 refuses without a matching same-day backup.
- `users.sh` — list users with last seen, friends, RSVPs, dating opt-in.
- `apply-migration.sh <file>` — apply + record one migration on prod.
`SUPABASE_PROJECT_REF=ikakeopprtfcvoyyxxkn bash scripts/prod/users.sh` points a read-only script at dev.

## Deploy workflow
- **Web**: commit + `git push origin main` → Vercel builds the Expo Web export (~4–7 min; slower than the old Next.js build because it installs `mobile/` deps + runs `expo export`). Rollback = Vercel Instant Rollback.
- **Mobile**: JS-only changes ship via `eas update`; native changes need `eas build`.
- Event syncs run on Supabase **pg_cron** → Edge Functions (`supabase/functions/sync-*`); trigger/test locally with `supabase functions serve` or invoke via the Supabase dashboard (no more Vercel cron endpoints).
- **All pg_cron jobs are PAUSED** (`active = false`, dev + prod, 2026-09-01) to stop Mapbox spend while the app has no users — migration `20260901233732_deactivate_all_cron_jobs.sql`, which documents the re-enable SQL. Syncs only run if invoked by hand.

## Contact matching identifiers
- Two hashes, two guarantees: `user_phones.phone_sha256` (SMS-verified only) and
  `users.email_sha256` (generated column over `lower(btrim(email))`; provider-verified for
  Google/Apple, unverified for password signups).
- The email hash sits on `users` — safe there only because `users.email` is already world-readable
  to signed-in users. Don't take that as licence to put other PII on `users`; see CLAUDE.md.
- Any code hashing an identifier must reuse `mobile/src/lib/{phone,email}.ts`. The client digest
  and the SQL must agree byte-for-byte or matches silently vanish.

## SMS / phone verification
- Phone numbers are verified through **Supabase Auth's phone-change flow**, not a custom OTP.
  `auth.users.phone` is the source of truth; a trigger mirrors confirmed numbers into
  `public.user_phones` for contact matching. Clients cannot write `user_phones` (RLS).
- GoTrue stores phone as **bare digits**, not E.164 — anything hashing a phone must re-add the `+`.
- GoTrue has **no unset-phone operation**; removal goes through the `public.remove_my_phone()` RPC.
- **Provider plan (2026-09-08):** Twilio Verify first (`[auth.sms.twilio_verify]`, no sender
  registration, ~$0.05/verification), toll-free plain Twilio (`[auth.sms.twilio]`, ~1¢/text) once
  its verification is approved. Both blocks live in `supabase/config.toml`; exactly one is
  `enabled`. SIDs + auth token are `env(...)` — export `SUPABASE_AUTH_SMS_TWILIO_ACCOUNT_SID`,
  `SUPABASE_AUTH_SMS_TWILIO_VERIFY_SERVICE_SID` (or `_MESSAGING_SERVICE_SID`) and
  `SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN` before `supabase config push`. `[auth.sms.test_otp]`
  covers testing without sends. The push replaces the whole `[auth]` block — diff against the
  dashboard first. After a real send works on dev: flip `PHONE_VERIFICATION_ENABLED`, `eas update`.

## Known conventions
- Types over interfaces
- Smaller components over larger
- Avatar uploads use the regular client + RLS-scoped storage path (`${auth.uid()}/*`); bucket enforces size + MIME (changed from admin-client/server-action on 2026-08-03)
- Docs kept terse — see `CLAUDE.md`
