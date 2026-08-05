# Mobile Migration — Progress Log

Companion to [`mobile-migration.md`](mobile-migration.md). Terse status by phase, appended as work happens.

## Legend
✅ done · 🟡 in flight · ⏳ waiting/scheduled · ❌ blocked · ⏸️ deferred

---

## Phase 0 — RLS audit ✅
**Completed 2026-08-03**

- Audit written → [`rls-audit.md`](rls-audit.md) (4 Critical + 4 Medium + 3 notes)
- Fix migration `20260803120000_rls_hardening_for_client_direct_access.sql` applied to dev + prod
  - invite_links SELECT restricted to owner
  - storage avatars scoped to owner's folder
  - events INSERT/UPDATE clamp source
  - friendships UPDATE with_check
  - series + users UPDATE with_check
  - 3 SECURITY DEFINER fns: `redeem_invite_link`, `get_friend_and_fof_user_ids`, `get_mutual_friends`
- `processInviteLink` server action refactored to use `redeem_invite_link` RPC (commit `400f5ff`)

Deferred to later phases: M3 (account deletion Edge Function → Phase 3).

Followups: rewrite `schema.sql` from live prod (currently drifted; `fof_allowlist` shown but was dropped in `20260530013554`); add negative tests locking in policy blocks.

---

## Phase 0.5 — Prototype week ⏸️
Skipped by decision (2026-08-03) — confident in stack choice.

---

## Phase 1 — Backend extraction 🟡
**Started 2026-08-03**

### Done
- Both sync scripts ported to Deno Edge Functions
  - `supabase/functions/sync-ticketmaster/`
  - `supabase/functions/sync-nyc-events/`
  - Shared helpers in `_shared/` (admin client, neighborhood polygon lookup, `forwardGeocode`)
  - `nyc-neighborhoods.json` duplicated to `_shared/` for bundling (Next.js copy remains until Phase 4)
  - `tsconfig.json` excludes `supabase/functions` from Next.js TS build
- Function secrets set on dev + prod (`TICKETMASTER_API_KEY`, `NYC_GOV_API_KEY`, `MAPBOX_ACCESS_TOKEN`)
- Vault secrets set on dev + prod (`supabase_url`, `anon_key`) for pg_cron env portability
- pg_cron migration `20260803140000_pg_cron_schedule_sync_edge_functions.sql` applied to dev + prod
- Both cron jobs registered + active on dev + prod (`0 8 * * *` UTC)
- Full pipeline verified end-to-end on both envs: `pg_net.http_post` → Edge Function → 200 → `{"synced":N}`

Commit: `9618f80`

### In flight
- ⏳ **2-day parallel parity window** — Vercel crons + Supabase pg_cron both fire at 08:00 UTC starting 2026-08-04. Compare event counts on both envs. Upserts idempotent so no data risk.

### Done (2026-08-03 continued)
- Avatar upload refactored — dropped Edge Function plan; server action now uses regular client (Phase 0's storage RLS makes admin unnecessary)
- Migration `20260803160000_avatars_bucket_constraints.sql` applied to dev + prod (file_size_limit 5MB, allowed_mime_types JPEG/PNG/WebP)
- CLAUDE.md decision updated to reflect new avatar approach

### Not started yet
- ⏳ Remove crons from `vercel.json`, redeploy Next.js (after parity confirmed)

### Gotcha logged
- `vercel env pull` masks any env var marked "sensitive" as literal `[SENSITIVE]`. If pulling values programmatically, use `supabase projects api-keys` for Supabase keys or copy from Dashboard directly. Cost us one round-trip on prod today — set secrets to the literal string `[SENSITIVE]` before catching it.

---

## Phase 2 — Expo scaffolding 🟡
**Started 2026-08-03**

### Done
- Bootstrapped Expo Router project into `mobile/` via `create-expo-app@latest` (Expo SDK 57, Expo Router 57, React 19.2.3, RN 0.86.2, react-native-web 0.21)
- Coexistence strategy: Expo lives in `mobile/` subdirectory with its own `package.json`, `node_modules`, config. Root Next.js untouched. Root `tsconfig.json` excludes `mobile/`.
- Branding: `app.json` name/slug/scheme set to Atlas
- NativeWind 4.2.6 + Tailwind 3.4.19 installed; `tailwind.config.js`, `babel.config.js`, `metro.config.js` wired; `src/global.css` has Tailwind directives; imported in root layout
- `nativewind-env.d.ts` adds NativeWind's `className` prop types + CSS module declaration
- Supabase JS client + `expo-secure-store` installed
- `src/lib/supabase.ts` — universal storage adapter (SecureStore on native, localStorage on web); reads `EXPO_PUBLIC_SUPABASE_*` from env
- `mobile/.env.local` created with dev Supabase URL + anon key (gitignored via `.env*.local`)
- `src/app/index.tsx` — Atlas-branded hello-world exercising NativeWind classes + Supabase session check
- Root `package.json` shims: `npm run mobile`, `mobile:web`, `mobile:ios`, `mobile:android`
- Typecheck clean on both root (Next.js) + `mobile/` (Expo)

### Done (2026-08-04)
- Web hello-world verified in browser (`npm run mobile:web` → localhost:8081 shows Atlas branding + "no session" from Supabase). NativeWind + Supabase client both proven end-to-end.
- Expo account created (`chuckledoodle`); `eas-cli` installed globally
- `eas init` linked project as `@chuckledoodle/atlas` (projectId `4447b8b6-...` in `app.json`)
- `eas build:configure` generated `mobile/eas.json` with three profiles: development / preview / production

### Not started yet (deferred to next chunks)
- ✅ Bundle ID `com.chuckgerard.atlas` set in `app.json` (both iOS `bundleIdentifier` and Android `package`). Store reservations deferred: Apple can auto-create at first EAS Build; Google Play reservation deferred to Phase 5 pre-submission.
- ✅ `react-native-maps` installed (1.27.2) + platform-split Map component created (`map.native.tsx` uses react-native-maps; `map.web.tsx` is a placeholder; `map.tsx` acts as TS resolution stub). Real Leaflet integration on web deferred to Phase 3 when Explore/Friends screens land.
- ✅ Sentry SDK — `@sentry/react-native` installed + config plugin registered. `EXPO_PUBLIC_SENTRY_DSN` in `mobile/.env.local` (dev) and as EAS Secret across all 3 build profiles. `Sentry.init()` runs before render; root layout wrapped with `Sentry.wrap()`. Metro config uses `getSentryExpoConfig` for source-map hooks. **`SENTRY_DISABLE_AUTO_UPLOAD=true`** set in all EAS build profiles (Sentry's source-map upload requires `SENTRY_AUTH_TOKEN` + org slug which we haven't wired yet — remove this flag from `production` profile when we do). tracesSampleRate: 0 in dev, 0.2 in prod. Errors always captured.
- ✅ PostHog SDK — `posthog-react-native` 4.61.4 + peer deps installed. Root layout wrapped in `PostHogProvider`. Env vars `EXPO_PUBLIC_POSTHOG_KEY` + `EXPO_PUBLIC_POSTHOG_HOST` in `mobile/.env.local` (dev) and as EAS Secrets (used across all build profiles). `captureAppLifecycleEvents: true`. Session replay off by default.
- ✅ Prod env vars via EAS Secrets — 2026-08-04. Created 4 project-scoped secrets (dev + prod URL and anon key). `eas.json` per-profile env: development + preview reference `*_DEV` secrets, production references `*_PROD`. Values never in git.
- 🟡 Universal Links / App Links — 2026-08-04. Plumbing on `event-planner-plum-chi.vercel.app`. `mobile/app.json` sets iOS `associatedDomains` + Android `intentFilters` (autoVerify). Next.js AASA served via `/api/well-known/aasa` route handler (Content-Type: application/json, no cache); assetlinks.json is a public static file. Both rewritten to `/.well-known/*` URLs via `next.config.ts`. Middleware skips `.well-known/*` so unauthed pulls from Apple/Google succeed. **iOS Team ID `9XERV27879` wired in.** **Still blocked:** SHA-256 signing cert fingerprint (`__SHA256_FINGERPRINT__` in `public/assetlinks.json`) — needs first EAS Build's Android signing output.
- ✅ First `eas build --profile development --platform ios` succeeded 2026-08-04. Installed on Chuck's iPhone (needed Developer Mode enabled per iOS 16+). Dev client connects to Metro via LAN; app renders NativeWind hello-world on real hardware. Android build skipped for now — Chuck deferred to focus on iOS. Universal Links Android side (`__SHA256_FINGERPRINT__` in `public/assetlinks.json`) stays stubbed until first Android build.

Phase 3 (screens rebuild) blocked until Phase 2 is fully done.

## Phase 3 — Screens rebuild ✅
**Started 2026-08-04 · Completed 2026-08-05**

### Done — Auth foundation
- Route restructure into Expo Router groups: `src/app/(auth)/` for public routes, `src/app/(app)/` for protected routes with bottom tabs. Existing `index.tsx` + `explore.tsx` moved into `(app)/`.
- `src/lib/auth.tsx` — `AuthProvider` + `useSession` hook. Subscribes to `supabase.auth.onAuthStateChange`; whole tree re-renders on sign-in/out.
- Root `_layout.tsx` — providers (Sentry, PostHog, Theme, Auth) + `AuthGate` component. Segment-aware redirect: unauthed users get sent to `/(auth)/login`, authed users leaving the auth group get sent into `/(app)`. Splash screen hides once session state resolves.
- `src/app/(auth)/_layout.tsx` — Stack navigator, no chrome.
- `src/app/(app)/_layout.tsx` — bottom tabs (moved AppTabs here from root).
- `src/app/(auth)/login.tsx` — Atlas-branded login screen (dark, brand blue, matches web). Email + password. Sign in / Sign up toggle. Error + loading states.
- `src/app/(app)/index.tsx` — updated to show current user email + a Sign out button (using `useSession()` + `supabase.auth.signOut`).

### Not started yet
- ✅ Google OAuth — works end-to-end on real iOS hardware. Existing per-env Google OAuth clients (one for dev, one for prod, already set up for the Next.js web app) reused. `atlas://auth/callback` added to Supabase's redirect URL allow-list on both dev + prod. Only cosmetic issue: iOS's ASWebAuthenticationSession OS dialog shows the raw Supabase project subdomain during sign-in — fixable via Supabase Pro custom domain, deferred to closer to App Store launch.
- ✅ Sign in with Apple — client wired + Supabase Apple provider enabled on dev + prod. Works end-to-end on real iOS hardware. Secret Key field left blank (native id_token flow doesn't need OAuth JWT client secret; Supabase verifies the identity token directly against Apple's public keys). Fresh EAS dev build was needed for the Sign in with Apple entitlement to land.
- ✅ Onboarding screen `(auth)/onboarding.tsx` — name entry with same completeness rule as Next.js (`isProfileComplete(name, email)` in `lib/auth.tsx`). AuthGate now 3-way: no session → login; session + incomplete profile → onboarding; session + complete → app.
- ✅ Profile screen `(app)/profile.tsx` — editable name, bio, `is_bridge` toggle, sign out. Added to bottom tabs (placeholder icon reuses home.png; TODO real icon).
- ✅ AuthProvider fetches `public.users` row alongside session; exposes `profile` + `refreshProfile()`. Every screen can read profile via `useSession()`.
- ✅ Avatar upload — `expo-image-picker` installed + config plugin registered (adds `NSPhotoLibraryUsageDescription` on iOS). Profile screen has a tappable circular avatar (initial letter fallback). Flow: request permission → launchImageLibraryAsync (square crop, 0.8 quality) → fetch(uri).arrayBuffer() → `storage.from('avatars').upload(user.id/avatar)` (RLS scopes to owner's folder per Phase 0) → update `users.profile_photo_url` with cache-busted public URL → refreshProfile. Debugging revealed a missing SELECT policy on `storage.objects` (required by `INSERT ... RETURNING *`) — fixed in migration `20260804170000_avatars_bucket_add_select_policy.sql`, applied to dev + prod, documented in `rls-audit.md` gotchas section.
- ✅ Account deletion (Apple 5.1.1(v)) — `supabase/functions/delete-my-account/` verifies caller JWT then uses service role to `auth.admin.deleteUser`. Cascade deletes propagate via existing FKs. Deployed to dev + prod. Profile screen has a destructive "Delete account" button behind a native confirmation dialog; on success, signs out (AuthGate then bounces to login).
- ✅ Friends map screen `(app)/index.tsx` — home tab. Edge-to-edge map (extends behind status bar, Google Maps-style). Ports web's `/friends`: `react-native-maps` `MapView` with custom `Marker` views (`CategoryPin` / `FriendPin`), 9-week time slider, Type/Friends pin-mode toggle. **On marker tap**: (1) map animates to center on the pin with a gentle zoom-in from wide views (preserves user's zoom if already close), offset northward so the pin lands above the sheet, (2) global `EventSheet` slides up. FOF activity works with **no new backend**: `event_interests` + `users` RLS allow authenticated reads, existing `get_friend_and_fof_user_ids()` RPC handles friendship-graph traversal. Support libs: `lib/event-categories.ts` (lucide-react-native icons + keyword rules), `lib/friend-graph.ts` (feed loader + closeness map). New deps: `lucide-react-native` (JS-only), `@react-native-community/slider` (native — required an EAS rebuild). **Deferred (v2):** GeoJSON neighborhood outlines, highlight-from-nav-param, mock-activity fallback.
- ✅ My Plans screen `(app)/my-plans.tsx` — second tab. Month-grid calendar (`components/plans/my-plans-calendar.tsx`) with prev/next nav, per-day event badges (Going = emerald, Interested = brand blue), tap-to-expand detail card with RSVP toggle + Remove. Tap "↗" on the card title to open the global event sheet. Pull-to-refresh. Empty state points to Profile tab for adding friends.
- ✅ Global Event Sheet (`components/events/event-sheet-context.tsx` + `event-detail-content.tsx`) — supersedes both the old marker-popup and the standalone Event Detail screen. Built on `@gorhom/bottom-sheet` (JS-only). Snap points [45%, 90%], drag handle, X button top-right, drag-down / tap-backdrop to close. `useEventSheet().openEvent(id, hint?)` triggers from any screen (map markers, My Plans calendar). **Progressive rendering**: caller passes a hint (title, date, venue, RSVP, friends) — sheet paints instantly, then fetches the full event row + all attendees in the background and merges as they land. Sheet exposes `refreshKey`; map + My Plans `useEffect(load, [refreshKey])` so pin badges + plan list stay in sync when RSVPs change inside the sheet.
- ✅ Shared `EventInterestButton` (`components/events/event-interest-button.tsx`) — Interested/Going toggle used by the sheet + My Plans detail card. **Optimistic UI**: local override state flips the button instantly; DB write happens in background; rolls back on error.
- ✅ Profile screen `(app)/profile.tsx` — consolidated: account settings (avatar, name, bio, FOF visibility, save) + **all friends management** (add-by-email, invite link, pending requests, accepted friends, block list placeholder) + sign out / delete account. The old standalone `/friends-list` route + Manage-button-on-map are gone; everything friend-management lives here.
- Tab order: **Friends map** (home) → **My Plans** → **Explore** (still placeholder) → **Profile**.
- ✅ Explore screen `(app)/explore.tsx` — full parity with web `/explore`:
  - **Sectioned feed** (For You → This Week → This Weekend → Next Week → Later). Later hidden by default; only shown when a source filter is active. Web's parallel-per-section query pattern preserved via `lib/explore-feed.ts` (mirrors page.tsx logic).
  - **For You ranking** computed 100% client-side using the same formula as web (`social × 8/3/2/1 + category × 3 + neighborhood × 2 + recency × 1`). Works because `event_interests` and `users` RLS both allow authenticated reads and the existing `get_friend_and_fof_user_ids()` RPC handles friendship-graph traversal — **no admin client, no new backend for the feed**.
  - **Filters bottom sheet** (`components/explore/filters-sheet.tsx`) with When / Source / Neighborhood (multi) / Venue (multi) chip pickers. State owned by the screen (no URL params on mobile). Clear + Apply.
  - **Event card** (`components/explore/event-card.tsx`) — cover-or-category-gradient thumb, date, title, venue+neighborhood, series pill, friend avatars + count, EventInterestButton. Tap opens the global event sheet with hint data (paints instantly).
  - **Create event** (`components/explore/create-event-sheet.tsx`) — bottom sheet with three modes:
    - Paste link → `parse-event-url` Edge Function fetches HTML, extracts JSON-LD + OG meta, auto-populates the form
    - Describe it → `parse-event-text` Edge Function (Gemini 2.5 Flash via Vercel AI Gateway) extracts structured fields from natural language
    - Manual — direct entry
    - On submit, `geocode` Edge Function runs the fallback chain (address → curated venue → live Mapbox venue → neighborhood centroid) and returns lat/lng/neighborhood. Event inserted, creator auto-RSVP'd as going, event sheet opens on the new event.
  - **New Edge Functions (deployed dev + prod, 2026-08-04):**
    - `parse-event-url` — Deno port of `lib/parse-event-url.ts` + `parseEventUrl` action; regex-based JSON-LD/OG parser (no JSDOM); 8s fetch timeout with browser UA; optional address geocode. No secret required.
    - `parse-event-text` — Uses `npm:ai@6` + `npm:zod@4`; routes `google/gemini-2.5-flash` through Vercel AI Gateway. Requires `AI_GATEWAY_API_KEY` secret (set on dev + prod).
    - `geocode` — Unified fallback chain shared by all mobile event-creation paths. Requires `MAPBOX_ACCESS_TOKEN` secret (already set on dev + prod).
  - **New shared Deno modules** (`supabase/functions/_shared/`): `parse-event-html.ts`, `venues.ts` (CURATED_VENUES + lookup), `centroids.ts` (NEIGHBORHOOD_CENTROIDS). `neighborhoods.ts` extended with `forwardVenueLookup` + NYC bbox filter.
  - **Mobile support lib ports** (`mobile/src/lib/`): `time-ranges.ts` (NYC-tz bucketing), `neighborhoods.ts` (APPROVED_NEIGHBORHOODS list only), `venues.ts` (POPULAR_VENUES list only), `sources.ts` (source enum + MY/FRIENDS sentinels), `explore-feed.ts` (feed loader + For You scorer).
  - **Deferred (v2):** desktop-style horizontal-scroll carousel for For You / sections (mobile uses stacked list which is more idiomatic anyway), custom date range picker (currently ISO-string TextInput), series creation UI in create-event (series field port deferred), native datetime picker (would need EAS rebuild for `@react-native-community/datetimepicker`; TextInput with `YYYY-MM-DDTHH:MM` hint works for MVP).

### Done 2026-08-05 (polish + missing web features)
- ✅ **Create-event FAB on Friends map** — parity with web's `<CreateEventForm variant="fab" />`. Bottom-right floating "+" opens the same `CreateEventSheet`. `CreateEventSheet` broadcasts via `bumpRefresh()` after insert so map pins + My Plans refresh automatically.
- ✅ **Long-press on map → create event with location** — long-press drops a pin; reverse-geocode via extended `geocode` Edge Function short-circuit path (polygon lookup only, no Mapbox) auto-fills the neighborhood; exact tap coords stashed so the event lands precisely where the user pressed (no fallback chain on submit).
- ✅ **Mapbox reverse-geocode fallback** — when NYC polygon lookup misses (Hoboken, Rockaway, LI, etc.), the `geocode` function's reverse path now calls Mapbox's `search/geocode/v6/reverse` with `types=neighborhood,locality,place` and returns the best label. Verified: Hoboken coords → "Hoboken".
- ✅ **Create-event UX polish** — Describe-it tab first + default; form fields hidden by default (revealed after successful parse, on Manual tab, on long-press hint, or via a "Show fields" link). Keeps the form lightweight and non-intimidating.
- ✅ **Explore card slimmed** — cover 80→72, padding p-3→p-2.5, gap-1→gap-0.5. RSVP button gained a `variant="icons"` (stacked circular icon-only buttons) so the tight card slot doesn't produce long-and-thin labeled buttons.
- ✅ **Invite deep-link handler** `app/invite/[token].tsx` — calls existing `redeem_invite_link` RPC and shows success / already-friends / error states. Success bounces home after 800ms.
- ✅ **Friend detail as global bottom sheet** (`useFriendSheet().openFriend(id)`) — direct-friend view (bio + their Going/Interested event rows) or non-friend view (bio + Send-request/Accept + Mutual friends from `get_mutual_friends` RPC + top-neighborhoods/venues bar charts). Attendee rows in event sheet, host card, and Profile friends list all tap-through to this sheet. Nested taps work: mutual friend inside the sheet swaps to their profile.
- ✅ **Profile screen restructured into 3 tabs** — segmented control at top switches between:
  - **Friends**: existing management block (add-by-email, invite link, pending, list, block list placeholder)
  - **Chart** (new): "punchy identity" view — NYC coordinate header, auto-generated vibe chips (`Bushwick regular`, `music soul`, `Weekend animal`, `Night owl`, `Regular at Elsewhere`, `Wide net`), big attended-count + upcoming-count stat pair, colored category taste chips, bar charts for top neighborhoods / venues / crew
  - **Settings**: avatar, name, bio, FOF toggle, save, sign out, delete
- ✅ **Filters sheet UX** — Apply button renamed **Go**, docked in a `BottomSheetFooter` (absolute-positioned View didn't render reliably). Draft state now syncs with parent's committed value via `useEffect` so reopening shows current selection instead of stale state.
- ✅ **Share button on event sheet** (`components/events/share-sheet-*`) — icon-button beside the RSVP toggle opens a global share sheet. Two modes:
  - **Friend picker**: horizontal row of friend avatars. Tap → local "Sent ✓" marker. Matches web's `SendButton` stub behavior; real push wiring is a follow-up (needs `expo-notifications` + push token registration + delivery Edge Function).
  - **Native share**: "More sharing options" button fires RN `Share.share()` with the universal-link URL (`event-planner-plum-chi.vercel.app/events/{id}`). Opens iMessage / mail / WhatsApp; recipient tap lands on web or Atlas if installed.
- ✅ **My Plans direct-to-sheet** — Tapping a day-cell event now opens the global event sheet immediately (previously required opening an intermediate detail card + tapping an arrow). RSVP toggle inside the sheet acts as the remove control.

### Architectural notes from Phase 3 iteration
- **Non-tab routes must live outside the `(app)` group.** `(app)/_layout.tsx` only renders `NativeTabs` (no `<Slot />`), so nested files under `(app)/` don't mount. Direct siblings of tab routes work; nested dirs don't. Root layout's `<Slot />` handles top-level routes fine — that's why `app/events/[id].tsx` (before it was folded into the sheet) and `app/invite/[token].tsx` live at root.
- **Bottom sheet portals + context**: `@gorhom/bottom-sheet`'s `BottomSheetModal` **teleports its children up to wherever `BottomSheetModalProvider` is mounted**. So any React context the modal's children need to consume must have its `Provider` mounted **above** `BottomSheetModalProvider`, not below. The unified `SheetsProvider` (`components/sheets-provider.tsx`) wraps `EventSheetContext.Provider` + `FriendSheetContext.Provider` around `BottomSheetModalProvider` so both modals can consume both contexts (needed for tapping a friend from inside the event sheet). Learned the hard way — cost multiple rounds of misdiagnosis; documented here to save future me.
- **RSVP button is plain RN `Pressable`, not gorhom `TouchableOpacity`** — Pressable inside `BottomSheetScrollView` fires `onPress` correctly here despite documentation suggesting otherwise. If a tap "doesn't work," add `console.log` at both the caller and the context callee before theorizing.
- Root layout wraps everything in `GestureHandlerRootView` (required by gorhom) + `SheetsProvider`. The sheets are portals — present over any screen.

## Phase 4 — Cutover ⏳
Not started. Skipping ahead to Phase 5 first (ship mobile) so the App Store / TestFlight flow can begin battle-testing while the web app keeps working. Web cutover can happen after TestFlight is live and validated.

## Phase 5 — Ship mobile 🟡
**Started 2026-08-05**

---

## Housekeeping done 2026-08-03
- Deleted 4 stale local + remote branches (`atlas-rebrand`, `feat/event-add-ux`, `feature/map-redesign-pins`, `feature/social-graph-plumbing-and-map-address`)
- `.claude/` added to `.gitignore`
- Installed `libpq` locally for psql access to Supabase pooler (`/opt/homebrew/opt/libpq/bin/psql`)
- Migration `20260802120000_events_optional_venue_add_street_address.sql` applied to dev + prod (unrelated but landed same day)

## Housekeeping done 2026-08-03 (continued)
- Supabase CLI upgraded 2.101.0 → 2.111.0 (brew)
- Vercel CLI upgraded 58.0.0 → 58.4.4 (npm -g)
- `supabase/schema.sql` regenerated from live `supabase db dump --schema public` (was drifted — showed `fof_allowlist`; now includes new SECURITY DEFINER fns)
- `docs/stack.md` — added gotcha note about `vercel env pull` masking sensitive vars

## Housekeeping still pending
- Env var rename `NEXT_PUBLIC_*` → `EXPO_PUBLIC_*` (Phase 2 prep)
- Feature freeze decision on the web app during migration
- Column-level trigger on `friendships` for full immutability (audit followup)
- Hide `users.email` behind function-based search (audit followup)
- Negative RLS tests locking in Phase 0 policy blocks (audit followup)
- Remove `CRON_SECRET` from Vercel env once `vercel.json` crons are gone
- Consider marking Ticketmaster/NYC.gov/Mapbox as "shared" (not "sensitive") in Vercel
