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

## Phases 2–5 ⏳
Not started.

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
