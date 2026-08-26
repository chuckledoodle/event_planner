# Repo orientation for agents

This repo is **"Our Atlas"** — a NYC social-events app. As of the Phase 4 cutover (2026-08-26) it is a **single universal Expo app**, not a Next.js app.

- **`mobile/`** — the Expo Router app (iOS + Android + Web). This is where almost all app code lives. **Read `mobile/AGENTS.md` before writing app code** (Expo SDK has breaking changes vs. training data).
- **`supabase/`** — Postgres migrations, RLS, Deno Edge Functions, pg_cron.
- **Root** — only shared `lib/{event-categories,calendar-utils,venues}.ts` + `types/` (used by `scripts/` and Vitest unit tests) and `vercel.json` (the Expo Web build config). The old Next.js `app/`, `components/`, `proxy.ts`, etc. were deleted.

Web is served at `event-planner-plum-chi.vercel.app`: Vercel runs `cd mobile && expo export --platform web` (see `vercel.json`), remapping `NEXT_PUBLIC_SUPABASE_*` → `EXPO_PUBLIC_*` at build time. **Don't remove the `NEXT_PUBLIC_SUPABASE_*` Vercel env vars** — the build still reads them.

See `docs/stack.md` for details.
