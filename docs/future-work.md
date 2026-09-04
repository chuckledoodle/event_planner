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
- **Add friends from contacts** — growth feature. Spec: [`specs/add-friends-from-contacts.md`](specs/add-friends-from-contacts.md).
- **Prune dead Vercel env vars** — `CRON_SECRET`, `TICKETMASTER_API_KEY`, `MAPBOX_ACCESS_TOKEN` (server), `AI_GATEWAY_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are unused since the backend moved fully to Supabase. **Keep** `NEXT_PUBLIC_SUPABASE_*` (the web build remaps them) and `EXPO_PUBLIC_MAPBOX_TOKEN`.
- **Dev Supabase allow-list** — remove the dead redirect `https://atlas-web-preview.vercel.app/auth/callback` (that preview project was deleted).
- **Web per-tab state** — the web shell renders screens via `<Slot>`, so switching tabs remounts them (the Atlas map resets its position). Restore per-tab state preservation if it becomes annoying.
- **Duplicate accounts via Sign in with Apple** — "Hide My Email" returns an app-scoped relay address, so Supabase's email-based auto-linking can't match an existing Google/email user and creates a second account (same person, separate friends + events). Inherent to SIWA: asking for the real email afterwards is exactly what guideline 4 forbids. Remedy if it bites — a "Link Apple/Google" button in Settings calling `supabase.auth.linkIdentity()` (user must already be signed in; needs manual linking enabled in Supabase Auth). Do it *after* 1.0.1 is approved — it changes the login/account surface and shouldn't ride along with a build going back to App Review. Note `linkIdentity` only prevents duplicates; merging two accounts that already exist needs a custom admin Edge Function and is worth building reactively.
- **Repo rename** — optional `event_planner` → `atlas` for consistency with the product name.
- **Custom domain `ouratlas.world`** — bought 2026-08-27, not wired up. Touches web *and* native (Universal Links). See "Custom domain: `ouratlas.world`" below.


## Custom domain: `ouratlas.world` (bought 2026-08-27, Porkbun)

Not set up yet — deliberately deferred until the current App Store submission clears.
**It is not a web-only change:** the hostname `event-planner-plum-chi.vercel.app` is load-bearing
in 5 places, 2 web and 3 native.

| Where | What | Ships how |
|---|---|---|
| Vercel project `event-planner` (`prj_yVRBUqj4n5qeARzi8XNZnCYDskLa`) | serves the Expo Web export | DNS only |
| Supabase auth redirect allow-list (dev + prod) | Google OAuth PKCE callback on web | dashboard config |
| `mobile/app.json` iOS `associatedDomains` | `applinks:...` | **new EAS Build + submission** |
| `mobile/app.json` Android `intentFilters` host | App Links autoVerify | **new EAS Build** |
| `invite-link-card.tsx` `INVITE_BASE`, `share-sheet-content.tsx` `EVENT_URL_BASE` | share/invite URL bases | `eas update` (JS-only) |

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

**Unrelated cleanup spotted:** stray Vercel project `event-planner-plum-chi`
(`prj_zaMdnhXkXHNkFwZI1DTFsDB43zic`, created 2026-08-26, no production URL) — looks like an
accidental `vercel` deploy. The real project is `event-planner`. Safe to delete.
