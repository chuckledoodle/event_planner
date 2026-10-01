# Future work / backlog

Post-launch follow-ups. None are blockers. (Created 2026-08-27.)

## Install nudges (steer web users → the native app)

The device-aware web install banner (dismissible) is **live**. Remaining nudges — most need the App Store **numeric App ID**, which arrives when the app is approved:

- **iOS Smart App Banner** — add `<meta name="apple-itunes-app" content="app-id=XXXXXXXXXX">` to the web app's `<head>`. Safari on iPhone renders a native "Open in the app" banner that deep-links to the App Store (or opens the app if installed). *Needs App ID.*
- **Real App Store link** — update the single constant `APP_STORE_URL` in `mobile/src/lib/app-store.ts` with the real numeric ID. Flips everywhere at once: the `/get-app` page link + QR **and** the install banner's mobile "Get the app" CTA (which currently falls back to `/get-app` while the ID is a placeholder). *Needs App ID.*
- **"Open in app"** for people who already installed — reuse the Universal Links / AASA already wired; offer an "Open in app" action to mobile-web visitors so returning users get pulled into the native experience.
- **Contextual push-notification nudge** — at high-intent moments (sharing, RSVP), a small "Get notified when friends make plans → get the app." Push notifications are the app's clearest edge over web.

## Other open follow-ups

- **Web observability** — set `EXPO_PUBLIC_SENTRY_DSN` + `EXPO_PUBLIC_POSTHOG_KEY` / `EXPO_PUBLIC_POSTHOG_HOST` on the Vercel project so the **web** build has crash reporting + analytics (mobile already does; same public-by-design values).
- **Add friends from contacts — BUILT, merged into the 1.0.2 branch on 2026-09-08.** Spec: [`specs/add-friends-from-contacts.md`](specs/add-friends-from-contacts.md). See "Contacts feature: parked pre-merge" below.
- **Prune dead Vercel env vars** — `CRON_SECRET`, `TICKETMASTER_API_KEY`, `MAPBOX_ACCESS_TOKEN` (server), `AI_GATEWAY_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are unused since the backend moved fully to Supabase. **Keep** `NEXT_PUBLIC_SUPABASE_*` (the web build remaps them) and `EXPO_PUBLIC_MAPBOX_TOKEN`.
- **Dev Supabase allow-list** — remove the dead redirect `https://atlas-web-preview.vercel.app/auth/callback` (that preview project was deleted).
- **Web per-tab state** — the web shell renders screens via `<Slot>`, so switching tabs remounts them (the Atlas map resets its position). Restore per-tab state preservation if it becomes annoying.
- **Duplicate accounts via Sign in with Apple** — "Hide My Email" returns an app-scoped relay address, so Supabase's email-based auto-linking can't match an existing Google/email user and creates a second account (same person, separate friends + events). Inherent to SIWA: asking for the real email afterwards is exactly what guideline 4 forbids. Remedy if it bites — a "Link Apple/Google" button in Settings calling `supabase.auth.linkIdentity()` (user must already be signed in; needs manual linking enabled in Supabase Auth). Do it *after* 1.0.1 is approved — it changes the login/account surface and shouldn't ride along with a build going back to App Review. Note `linkIdentity` only prevents duplicates; merging two accounts that already exist needs a custom admin Edge Function and is worth building reactively.
- **Repo rename** — optional `event_planner` → `atlas` for consistency with the product name.
- **Custom domain `ouratlas.world`** — bought 2026-08-27, not wired up. Touches web *and* native (Universal Links). See "Custom domain: `ouratlas.world`" below.
- **Event landing page + in-app route for `/events/<id>` — BUILT 2026-09-30** (`feat/event-invite-links`): `app/events/[id].tsx` + anon `event_invite_preview` RPC; share sheet has Copy link + system share, both `/events/<id>?invite=<generic token>` on `ouratlas.world`; landing shows inviter + friends-going count (counts only), explicit "Add <name> as a friend". Flag `EXTERNAL_EVENT_SHARE_ENABLED` is ON. Open: web `og:` tags per event (static export can't; needs an edge/function or prerender).
- **Notify when a friend RSVPs to an event I'm going to** — the `rsvp` push only goes to `events.created_by` (user-created events; curated events notify nobody). Idea: also notify attendees when a friend marks going/interested on an event they're going to. Decide volume rules first (friends only? going only? one push per event?). Raised 2026-09-11 from the parents' TestFlight test.


## Events pipeline (after the 2026-09-14/15 pass)

- **Pay for AI Gateway credits** — `process-curated-events` is rate-limited on the free tier; ~500 prod queue rows (mostly NYPL) wait. After top-up: one drain, then shrink `models.ts` to one cheap model.
- **Re-enable crons** — all sync jobs paused since 09-01. NYC.gov + NYC Parks + New York Cares weekly would stay far inside Mapbox's free tier; the New York Cares feed only lists ~2 weeks ahead, so it empties without a run.
- **More `preClassified` sources** — anything with a fixed category (volunteer feeds, film venues) skips the LLM and the queue entirely.
- **NYC Geoclient subscription** (free, same NYC API portal) — blockface + intersection geocoding; recovers ~83 greenmarket/street-fair rows Mapbox can't place.
- **NYC.gov leftovers** — ~140 events/window at libraries, health centers, schools (not parks). Options: second offline index (NYPL/BPL/QPL branches, DOHMH sites) or Search Box POI lookup gated on name match like New York Cares does.
- **New York Cares `partners.json`** — add addresses for recurring unpinned venues (9 one-offs left); run response lists them.
- **More volunteer adapters** — NYC Service opportunities on NYC Open Data (structured), park conservancies (Prospect Park Alliance, Central Park Conservancy, Riverside Park, Brooklyn Bridge Park), GrowNYC shifts. New York Cares (largest) is done.
- **Notifications** — dismiss a delivered friend-request push once accepted; per-type foreground rules instead of the current blanket drop; server-side suppression needs `users.last_seen_at` written (nothing writes it today).
- **Login** — Apple → Google → email order shipped; if Apple-first raises duplicate-account reports, do the `linkIdentity` item above first.

## Custom domain: `ouratlas.world` (bought 2026-08-27, Porkbun)

**Live.** Apex is canonical since 2026-10-01 (`www` → apex 308, flipped via the Vercel project-domains API; the CLI has no flag and the auto-mode classifier blocks it, so Chuck runs the script). Apex serves the AASA directly; `associatedDomains` claims apex only, so links must never be minted on `www`. Supabase allow-lists (dev + prod) already carry the apex callback. The rest of this section is the original plan, kept for the ordering trap.
**It is not a web-only change:** the hostname `event-planner-plum-chi.vercel.app` is load-bearing
in 5 places, 2 web and 3 native.

| Where | What | Ships how |
|---|---|---|
| Vercel project `event-planner` (`prj_yVRBUqj4n5qeARzi8XNZnCYDskLa`) | serves the Expo Web export | DNS only |
| Supabase auth redirect allow-list (dev + prod) | Google OAuth PKCE callback on web | dashboard config |
| `mobile/app.json` iOS `associatedDomains` | `applinks:...` | **new EAS Build + submission** |
| `mobile/app.json` Android `intentFilters` host | App Links autoVerify | **new EAS Build** |
| `lib/friend-discovery.ts` `INVITE_URL_BASE`/`PROFILE_URL_BASE`, `lib/event-invites.ts` `EVENT_URL_BASE` | share/invite URL bases (all on `ouratlas.world` since 1.0.2 / 2026-09-30) | `eas update` (JS-only) |

**Ordering trap:** the two URL-base constants look like a safe JS-only change, but a shared link
pointing at `ouratlas.world` while the installed binary still only claims `...vercel.app` in
`associatedDomains` falls through to Safari instead of opening the app. They must move *after* a
binary carrying the new domain is live — not with it, and never before.

**`...vercel.app` must keep serving indefinitely.** Already-installed builds only recognise that
host for Universal Links, so don't set a Vercel redirect on it. Both hosts serve the same app.

**DNS as of 2026-08-27:** Porkbun default nameservers; apex A → `207.207.210.229` / `.107`
(parking), `www` CNAME → `pixie.porkbun.com`. Nothing to break. No Porkbun API creds stored locally
— API access is per-domain and off by default.

**Open decisions (unanswered):**
1. DNS control — keep Porkbun authoritative and paste records by hand, use a Porkbun API key, or
   move NS to `ns1/ns2.vercel-dns.com` and manage via `vercel dns`.
2. Canonical host — apex vs `www`. Sticky: it lands in `associatedDomains`, the App Store listing
   fields (`docs/app-store-listing.md`), and every generated share link. Changing it later costs
   another native build.

**Suggested order:** (1) attach domain + DNS + Supabase allow-lists — web-only, safe any time;
(2) fold the `app.json` domain change into the next EAS build *after* 1.0.1 is approved, adding the
new host **alongside** the `.vercel.app` one; (3) flip the URL-base constants via `eas update` once
that build is live; (4) update `docs/app-store-listing.md` URLs.



## Contacts feature: parked pre-merge (2026-08-27) → merged into `fix/1.0.2-polish` (2026-09-08)

1.0.1 went live on 2026-09-08 and the branch was merged into the 1.0.2 release branch the same
day. The notes below describe the parked state; the migration workaround stops applying once
1.0.2 lands on `main`.

**Branch:** `feat/add-friends-from-contacts` — 7 commits, pushed to origin, no PR opened.
`main` is untouched at `b38f41b`.

**Already live, ahead of the code:** all 4 migrations and the `match-contacts` Edge Function are
deployed to **dev and prod**. This is the safe direction (purely additive, and the deployed web
build doesn't know they exist) but it means prod schema is ahead of `main`. Don't be surprised by
`user_phones`, `users.email_sha256`, `remove_my_phone()`, or the `sync_verified_phone` trigger on
`auth.users` showing up in prod before any of this ships.

**What works vs. what's dormant:**
- Email-based contact matching works end to end — no SMS provider needed.
- Phone matching is code-complete but **inert**: verified-only means `user_phones` can't be written
  without an OTP, and no SMS provider exists.
- The phone UI is hidden behind `PHONE_VERIFICATION_ENABLED` in `mobile/src/lib/features.ts`
  (`false`), so nothing dead is exposed to users.

**To resume, in order:**
1. `eas build` — **the contacts UI has never run on a device.** `expo-contacts` is a native module,
   so `eas update` can't carry it, and the code targets the SDK 57 `Contact.getAll()` API that
   replaced the deprecated `getContactsAsync`. This is the biggest untested surface; everything
   verified so far is backend + typecheck.
2. Submit with the updated privacy labels (Phone Number + Contacts already in `app.json` and
   `docs/app-store-listing.md`).
3. Open the PR and merge → Vercel auto-deploys web. Schema is already in place, so ordering is safe.

**To turn phone matching on later** (independent of the above): provision Twilio, fill
`[auth.sms.twilio]` in `supabase/config.toml`, `supabase config push`, flip
`PHONE_VERIFICATION_ENABLED` to `true`, `eas update`. No migration, no rebuild, no App Store review
— it's a JS-only change. US sends also need A2P 10DLC registration (Sole Proprietor path is the
light one for an individual developer).

**Known loose end:** 20 pre-existing `react-hooks/set-state-in-effect` lint errors across 15 files,
untouched on purpose — a real refactor with behaviour risk and no mobile test suite to catch
regressions. `expo lint` itself is fixed and all warnings are cleared.
