# Phase 4b — Web Cutover Plan

Status: ✅ **COMPLETE — executed 2026-08-26.** Web now serves the Expo Web build; Next.js deleted (PRs #2–#4). The `atlas-web-preview` throwaway project has been removed. Plan kept below as the record of what was done.

**Principle:** switch the build, don't move the domain. Delete Next.js only after the switch is verified live. Keep instant rollback available throughout.

## Repo facts that shape this
- Web served at `event-planner-plum-chi.vercel.app` (no custom domain; plain `.vercel.app` owned by the Next.js Vercel project). iOS `associatedDomains` points here.
- `vercel.json` = `{ "framework": "nextjs" }`. Cron routes already gone; only Next.js API route left is `app/api/well-known/aasa`. Backend fully on Supabase edge functions + pg_cron.
- **Sharp edge:** `next.config.ts` rewrites `/.well-known/apple-app-site-association` → AASA route and `/.well-known/assetlinks.json`. These Universal/App Links files MUST keep serving byte-identical at the same paths post-cutover.

## Mechanism (key decision)
Repurpose the **existing** Next.js Vercel project to build the Expo Web export instead of `next build`. Same project → same domain → OAuth allow-list + iOS associated-domain keep working. Do NOT move the hostname or create a new prod project.

## Steps

### 4b.0 Pre-flight (before touching prod)
1. Validate preview **signed-in**: 4 tabs, Discover (no For You), category filter, map tap→sheet, My Plans, Profile, account deletion, sharing.
2. Confirm Expo **web** OAuth `redirectTo` is an https callback route that exists and is allow-listed in Supabase (native uses `atlas://`).

### 4b.1 Prepare deploy config (non-destructive)
3. Add well-known files to `mobile/public/`: `apple-app-site-association` (extensionless) + `assetlinks.json`, copied verbatim from current AASA output + `public/assetlinks.json`.
4. Add `mobile/vercel.json`: `cleanUrls: true`; rewrites for the two well-known paths (+ `Content-Type: application/json` header on AASA); SPA fallback rewrite for dynamic routes (e.g. `/invite/[token]`).
5. Set **prod** `EXPO_PUBLIC_*` env on the Vercel project (Supabase prod URL+anon, Mapbox public token, Sentry DSN, PostHog). CRITICAL: export bakes in `mobile/.env.local` (dev) — without prod vars, prod web talks to dev DB. Never `EXPO_PUBLIC_`-prefix a secret.
6. Deploy to a **preview** of the real project (not prod) with these settings; validate incl. `/.well-known/apple-app-site-association` + a deep link.

### 4b.2 The switch (reversible)
7. Vercel project settings → Root Directory `mobile`, Framework `Other`, Build `npx expo export --platform web`, Output `dist`. Deploy to prod. Domain now serves Expo Web. Instantly reversible (Next.js not deleted yet).

### 4b.3 Verify prod (go/no-go)
8. Live: Google + Apple + email login; all tabs; map; `/privacy` `/terms` `/support`; AASA returns exact JSON; iOS Universal Link opens app; account deletion. Any failure → **instant Vercel rollback** to last Next.js deploy, fix, retry.

### 4b.4 Delete Next.js (separate commit, only after 4b.3 green)
9. Remove: `app/`, `proxy.ts`, `next.config.ts`, `lib/supabase/{server,admin}.ts`, root `components/`, Next-only root `lib/*`, `tests/e2e/*` + `playwright.config.ts`, Next deps from root `package.json`. Confirm nothing under `mobile/` or `supabase/` imports them.
10. Update `docs/stack.md` + `docs/mobile-migration-progress.md` (Phase 4 done).

### 4b.5 Cleanup
11. Remove dead Vercel env (`NEXT_PUBLIC_*`, `CRON_SECRET`) once confirmed unused. Delete throwaway `atlas-web-preview` project. Optional: rename repo `event_planner` → `atlas`.

## Rollback
Code deletion (4b.4) is after verification (4b.3), so any failure before then = one-click Vercel instant rollback to the previous Next.js deployment. After 4b.4, revert the delete commit + redeploy.

## Needs from Chuck
- Vercel dashboard changes (build settings + env) — not safe via CLI; provide values or grant access.
- Prod `EXPO_PUBLIC_*` values (or confirm already set).
- Timing: cut over when watchable for a few minutes and TestFlight isn't mid-review.

## Risk callouts
- TestFlight not out yet; migration doc parked Phase 4 until after it. Doing 4b now is ahead of that sequencing — conscious "yes" required.
- AASA is Apple-cached; validate with Apple's AASA validator post-cutover.
- No SSR/SEO after cutover (client SPA) — expected/acceptable.
