# Status — 2026-09-08

Living snapshot of in-flight work. Update when a track moves; delete tracks when they land.
Branch for everything below: `fix/1.0.2-polish` (not pushed, no PR). Prod untouched all day.

## Agreed order (2026-09-08) — tick as we go
1. [x] **Track 2 dev test** — passed 2026-09-08: real number verified via Twilio Verify, Apple
       sign-in confirmed. (`212-555-0001` is owned by seeded user test_carol; use `…0002`.)
2. [~] **Track 4, NYC part** — filter deployed to prod 2026-09-08; 58 of 3,179 prod rows match,
       backup taken; **awaiting Chuck's "delete"**. NOTE: all pg_cron jobs are paused on dev+prod
       since 09-01 (Mapbox cost) — syncs only run by hand; decide when to re-enable (see Track 4).
3. [~] **Track 1 build** — plumbing landed + applied to dev 2026-09-08 (migration, 2 functions,
       client lib, domain in app config, AASA). Next: UI file list → approval → UI pass.
4. [ ] **Track 4, auth part**: Chuck upgrades Twilio → prod `[remotes.prod]` push (Verify + allow-list).
5. [ ] **Submit 1.0.2** (manual release) → after live: OTA link-base flip to `ouratlas.world`.

Parallel, Chuck's side, non-blocking: toll-free verification; Supabase billing (dev → free org,
prod org → Pro). Track 3 is done except items folded into 4 and 5.

## Context
- **1.0.1 is live on the App Store** (since this morning, Apple ID 6798724467). Real users exist;
  every schema change must stay backward compatible with 1.0.1 clients.
- Contacts feature (parked since 08-27) is now merged into the 1.0.2 branch.

## Track 1 — 1.0.2 release (bug fixes + contacts)
**Done, committed:** date-range fixes (NYC-time bounds, clear button, 1-year cap, same-day),
chip/input clipping, "Profile picture updated", NYC.gov civic-notice filter (deployed to dev, 38
dev rows removed), contacts merged, Expo package drift fixed (launch crash), compact contacts card,
`app.json` 1.0.2. Dev client on Chuck's phone runs this.

**Still needed before submission** — the spec scope Chuck approved
(`docs/specs/contact-sync-and-friend-discovery.md`, phase 3):
1. Number-bound invites: `invite_links` columns, `create_phone_invite` RPC, `redeem-phone-invite`
   Edge Function, `expo-sms` send, "Bob joined" push.
2. Find Friends screen (On Our Atlas / Not on / New since last sync) + `contact_sync_log`.
3. Remove add-by-email UI.
4. Profile links: `profile_links` table + RPCs, `/p/[code]` web page, QR, clipboard welcome.
5. `associatedDomains` += `applinks:ouratlas.world` (+ Android host); AASA `/p/*` path.
6. Dev-client build → device test (invite path needs a second phone) → production build → submit
   with manual release. Privacy questionnaire: Contacts + Phone.
7. After 1.0.2 is live: flip `INVITE_BASE` / `EVENT_URL_BASE` to `ouratlas.world` (OTA).

**Rule reminder:** >5 files → confirm file list first; plumbing (migrations, functions) lands
and is checked in before UI.

## Track 2 — Phone verification (Twilio Verify)
**Done:** Verify service created (`VA87ee…`), creds in `.env.local`, dev auth config pushed
(Verify = SMS provider, test numbers `212-555-0001/0002` → `123456`), `PHONE_VERIFICATION_ENABLED
= true` committed. Dev auth block in `supabase/config.toml` now mirrors the dashboard (after
this morning's accidental overwrite — restored and verified via Management API).

**Needed:**
- [ ] Chuck: test in dev client Settings — fixed-code number, then real number. Trial accounts
      only text numbers added as **verified caller IDs** in the Twilio console.
- [ ] Chuck: confirm Sign in with Apple still works on dev (it was off ~30 min today).
- [ ] Chuck: upgrade Twilio to paid **before** prod users can verify.
- [ ] Prod push (needs "prod"): prod's `[auth]` differs from dev (allow-list shape, email
      autoconfirm on, no test numbers) → add a `[remotes.prod]` override section before pushing.
- [ ] Toll-free in parallel (Chuck, manual): Trust Hub profile → buy 8xx number → verification
      form (site now live with privacy + terms) → weeks → swap provider blocks + push.

## Track 3 — Domain `ouratlas.world`
**Done:** attached to Vercel `event-planner`, `www` → apex 308, nameservers on Vercel, cert
issued, HTTPS + AASA + `/privacy` + `/terms` serving. Dev allow-list has the new callback.

**Needed:**
- [ ] Prod allow-list += `https://ouratlas.world/auth/callback` (with the prod push above).
- [ ] `docs/app-store-listing.md` URLs → new host (at 1.0.2 submission).
- [ ] Keep `event-planner-plum-chi.vercel.app` serving forever (1.0.1 binaries only know it).

## Track 4 — Prod catch-up (all gated on "prod")
- [x] Deploy `sync-nyc-events` with the civic filter (2026-09-08).
- [ ] Delete the 58 matching prod rows (backed up; awaiting "delete").
- [ ] **Decide: re-enable pg_cron syncs.** Paused on dev + prod since 2026-09-01 to stop Mapbox
      spend (migration `20260901233732`, re-enable SQL inside it). With users live, the feed
      stops refreshing: newest prod NYC.gov row is 2026-10-31. Options: re-enable nyc + curated
      only, all jobs, or keep manual.
- [ ] Auth config push (Verify + allow-list) via `[remotes.prod]`.
- [ ] After 1.0.2 ships: nothing else pending.

## Decisions Chuck owns
| Decision | Options | Note |
|---|---|---|
| Supabase billing | move dev to a new free org, upgrade prod org to Pro ($25/mo) | prod has users, no backups on free |
| Build order for Track 1 | plumbing first (invites + profile schema), then UI | per CLAUDE.md |
| When to say "prod" | after dev verification test passes | unlocks Track 4 |
| Twilio upgrade timing | before prod push | trial can't text strangers |

## Lessons logged today (in memory + file comments)
- `supabase config push` applies without prompting when non-interactive; it replaces `[auth]`
  wholesale. Compare against the Management API first; Chuck runs pushes.
- Run `npx expo install --check` before any native build; drifted Expo packages crash at dyld.
- Chuck triggers EAS builds; hand over the command.
