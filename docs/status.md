# Status — 2026-09-08

Living snapshot of in-flight work. Update when a track moves; delete tracks when they land.
`fix/1.0.2-polish` merged to main + pushed 2026-09-08 evening (Vercel deployed). Follow-ups go on
small branches (`fix/1.0.2-followups`). Prod is level with dev.

## 2026-09-14/15 — data quality + volunteer sources (all on main, deployed dev + prod)
- **Geocoder**: `forwardGeocode` keeps the Mapbox hit in the named borough (Brooklyn duplicates
  Manhattan's numbered streets — Cooper Hewitt sat in East Flatbush) + NYC bbox; 388 (dev) / 398
  (prod) out-of-area rows deleted, 106 Cooper Hewitt rows fixed. Seeded sync drops upcoming rows
  of a series it can't place.
- **NYC.gov**: park/rec-center names resolve offline (`_shared/nyc-parks.ts`, index from NYC Open
  Data via `scripts/build-nyc-parks-index.ts`); standing listings (same title+venue 14+ days)
  skipped; `allDay` rows skipped (PR #15). Synced 510 → 1,016; volunteer 8 → 68.
- **Sources**: New York Cares live (272 sessions; 6 partner addresses added, 9 venues unpinned);
  curated cron = one call, function fans out via `fan_out_curated_sync` RPC over `sources.ts`
  (the cron list had missed 4 sources). Volunteer keywords widened; fitness titles → wellness.
- **Prod one-time pass done 2026-09-15** (~3,900 upcoming events). **Crons stay paused** (Chuck).
  **Blocked**: `process-curated-events` — Vercel AI Gateway free tier rate-limits every call;
  ~500 queue rows pending (mostly NYPL); fix = paid credits, then one drain. Don't tight-loop the
  processor (5-strike retry budget).
- **Mobile (JS, unshipped)**: onboarding name-only (phone in Settings); foreground pushes dropped;
  login ranks Apple → Google, email behind a link; Discover time-of-day (PR #16); contacts prompt
  copy (PR #18, **app.json string → needs a native build**).
- Open: Mom's Apple-name prompt unexplained (check her Apple ID authorizations); iOS login layout
  unseen on device; Geoclient subscription would recover ~83 greenmarket blockface addresses.

## Agreed order (2026-09-08) — tick as we go
1. [x] **Track 2 dev test** — passed 2026-09-08: real number verified via Twilio Verify, Apple
       sign-in confirmed. (`212-555-0001` is owned by seeded user test_carol; use `…0002`.)
2. [x] **Track 4, NYC part** — filter deployed to prod; 58 civic rows deleted 2026-09-08
       (3,179 → 3,121; backup in scratchpad). pg_cron stays PAUSED by Chuck's decision.
3. [x] **Track 1 build + solo device test** — done 2026-09-08 (follow-up fixes merged: Find
       Friends in-tab + cached, share/QR simplified, country-code picker, web rewrites, icons).
4. [x] **Track 4, auth part** — Twilio paid; prod auth patched via Management API 2026-09-08
       (Verify provider, template, test numbers, allow-list incl. ouratlas.world). `[remotes.prod]`
       override added to config.toml so a future push keeps prod's allow-list.
5. [~] **Submit 1.0.2** — production build → TestFlight two-phone test (invite + QR) → submit with
       manual release → after live: OTA `EVENT_URL_BASE` flip to `ouratlas.world`.

Parallel, Chuck's side, non-blocking: toll-free verification; Supabase billing (dev → free org,
prod org → Pro). Track 3 is done except items folded into 4 and 5.

## 1.0.2 follow-ups — branch `fix/1.0.2-data-integrity` (2026-09-11, uncommitted)
Source: parents' two-phone TestFlight test 2026-09-10. Twilio 21608 was the account's missing
Trust Hub profile (approved 2026-09-11, nothing to change in Supabase). Prod + dev auth config
verified identical via Management API: Verify provider, email confirm OFF.

**Plumbing — applied to dev AND prod 2026-09-11.** Prod dedupe first (backups in scratchpad):
2 duplicate friendship rows (Charlie↔dad) and 1 push-token row (Apple Test on Charlie's phone)
deleted by id. `delete-my-account` deployed to both. CLI relinked to dev. **Any build that still
selects `users.email` (1.0.1 store build, the parents' current TestFlight build) now errors on the
Friends panel — ship a new TestFlight build before the next two-phone test.**
Migrations:
- `20260911120000` friendships unique pair + no-self; event_interests SELECT = self + friends +
  FoF (`get_friend_and_fof_user_ids` now STABLE); `event_rsvp_counts()` for Discover ranking;
  events.visibility default `friends_only`, user_created can't be public.
- `20260911130000` blocks enforced on friendship/share inserts (`is_blocked_either_way`); shares
  only to friends, recipient may update `read_at` only; users UPDATE limited to profile columns,
  email follows auth.users via trigger; notification_tokens unique per token + claim trigger;
  invite_links legacy FOR ALL policy dropped; event_ingest_queue revoked; series read scoped.
- `20260911140000` users SELECT column grant (hides email/email_sha256/last_seen_at). **Breaks
  1.0.1 Friends panel until users update — accepted by Chuck 2026-09-11.**
- `delete-my-account` removes user_created events, series, avatar objects (deployed to dev).

**Client, done (tsc clean, lint = baseline 21):** email removed from friend rows/requests;
optimistic accept/decline; friend sheet seeded from name+photo hint (`openFriend(id, hint)`,
keyed by friendId) with a visible load error + retry; event sheet attendees paint before
closeness; Discover patches RSVP locally and ignores its own refreshKey bump;
`EventInterestButton.onChange` receives the written status. `lib/friend-requests.ts`
`sendFriendRequest`/`lookupFriendship` is now the only insert path (profile link, friend sheet,
contact match); friends list + share sheet dedupe by user id; Apple users whose name is the relay
prefix get the name step; `/p/<code>` shows the live relation (Realtime on friendships) and opens
the friend sheet once friends; `/p` + `/invite` dismiss open sheets, `/invite` success opens the
inviter's sheet; `keyboardShouldPersistTaps="handled"` on Settings, create sheet, share sheet,
Discover; SMS provider errors mapped to a generic message; Public option removed from the create
sheet; Discover ranking uses `event_rsvp_counts`; login shows a Retry / Sign out banner when the
profile row fails to load (`profileError` in auth context).

**Product batch, done (2026-09-11):** Settings autosaves (text on blur, switches on toggle, no Save
button; profile sync skips fields being edited); onboarding phone help text shortened; welcome
modal replaced by a no-friends empty state on the map (`feed.friendCount === 0`, links to
Profile → Friends); Ticket-pending list removed — calendar chips get a 🎟 marker and the event
sheet's chip reads "Got tickets? I'm going"; chart copy (no "Event fingerprint.", Taste →
Categories, Wide net → Eclectic, Top crew → Goes with); Friends panel is one "Add friends"
section, share button "Share my link" sends `Add me on Our Atlas: <url>`; invite candidates carry
every number on the card (mobile-labelled first) and the Invite button asks which when there are
several. **Next:** two-phone device test (parents), then prod: friendships dedupe + 3 migrations.

**2026-09-13 (after the simulator walk):** profile fetch retries on sign-in skew; Friends panel live
on friendships; bottom-sheet contents exposed to accessibility; series hidden from Discover browse
once any date has my RSVP, search exhaustive; RSVP'd date chips outlined in status colour; My Plans
snaps to the current month + reloads on focus; Discover + map refresh on tab focus / app foreground
when older than 5 min (`hooks/use-refresh-on-return.ts`). Lint: 19 pre-existing
`set-state-in-effect` flags left as-is by decision (fix alongside the caching migration).
Integration suite: `npm run test:integration` (38 checks). Maestro flows are drafts.

**Later:** TanStack Query migration (Chuck deferred 2026-09-11).

## Context
- **1.0.1 is live on the App Store** (since this morning, Apple ID 6798724467). Real users exist;
  every schema change must stay backward compatible with 1.0.1 clients.
- Contacts feature (parked since 08-27) is now merged into the 1.0.2 branch.

## Track 1 — 1.0.2 release (bug fixes + contacts)
**Done, committed:** date-range fixes (NYC-time bounds, clear button, 1-year cap, same-day),
chip/input clipping, "Profile picture updated", NYC.gov civic-notice filter (deployed to dev, 38
dev rows removed), contacts merged, Expo package drift fixed (launch crash), compact contacts card,
`app.json` 1.0.2. Dev client on Chuck's phone runs this.

**Spec scope (`docs/specs/contact-sync-and-friend-discovery.md`) — built 2026-09-08, on dev:**
1. [x] Number-bound invites (schema, `create_phone_invite`, `redeem-phone-invite`, `expo-sms`, push).
2. [x] Find Friends screen + `contact_sync_log` + on-device new-since-last-sync.
3. [x] Add-by-email removed.
4. [x] Profile links (`profile_links`, RPCs, `/p/[code]`, QR, clipboard welcome in onboarding).
5. [x] `associatedDomains` / intent filter / AASA gain `ouratlas.world` + `/p/*`.
6. [ ] Dev-client build → device test (invite path needs a second phone; web landing pages need
       the Vercel deploy of this branch) → production build → submit with manual release. Privacy
       questionnaire: Contacts + Phone.
7. [ ] After 1.0.2 is live: flip `EVENT_URL_BASE` (share-sheet) to `ouratlas.world` (OTA). The
       generic invite-link card is gone (2026-09-08); `/invite/<token>` still redeems old links.

**Device-test fixes so far (2026-09-08 pm):** match-contacts sub-batches lookups (500-hash
URL failed); Find Friends is an in-tab view with cached results + collapsed invite list; Friends
panel simplified to Find Friends row + "Share my profile" / "Show QR code" (modal); generic
invite-link card removed (route still redeems old links); empty-state copy updated.

**Event lifecycle (approved + built 2026-09-08, on dev):** `last_seen_at` / `hidden_at` /
`cancelled_at`, `sync_runs` log, guarded post-sync sweep (nyc_gov + ticketmaster only),
`archive-stale-events-monthly` cron **active** on dev. App: Discover/map/friend lists exclude
hidden (+ cancelled on Discover); My Plans + event sheet show Cancelled / No longer listed.
Prod has it too (2026-09-08).

**Known gaps / follow-ups:** `users` blanket SELECT policy still allows email lookup via API;
background contact sync + local notifications (phase 5); prod is level with dev as of 2026-09-08 pm.

**Rule reminder:** >5 files → confirm file list first; plumbing (migrations, functions) lands
and is checked in before UI.

## Track 2 — Phone verification (Twilio Verify)
**Done:** Verify service created (`VA87ee…`), creds in `.env.local`, dev auth config pushed
(Verify = SMS provider, test numbers `212-555-0001/0002` → `123456`), `PHONE_VERIFICATION_ENABLED
= true` committed. Dev auth block in `supabase/config.toml` now mirrors the dashboard (after
this morning's accidental overwrite — restored and verified via Management API).

**Needed:**
- [x] Dev test passed (real number verified; Apple sign-in confirmed) 2026-09-08.
- [ ] Chuck: upgrade Twilio to paid **before** prod users can verify.
- [x] Prod auth aligned 2026-09-08 (Management API PATCH, not a wholesale push).
- [ ] Toll-free in parallel (Chuck, manual): Trust Hub profile → buy 8xx number → verification
      form (site now live with privacy + terms) → weeks → swap provider blocks + push.

## Track 3 — Domain `ouratlas.world`
**Done:** attached to Vercel `event-planner`, `www` → apex 308, nameservers on Vercel, cert
issued, HTTPS + AASA + `/privacy` + `/terms` serving. Dev allow-list has the new callback.

**Needed:**
- [x] Prod allow-list has `https://ouratlas.world/auth/callback` (2026-09-08).
- [x] Listing URLs → `ouratlas.world` (doc + App Store Connect 1.0.2 via `eas metadata:push`, 2026-09-13; release set to manual). Age rating / categories untouched.
- [ ] Keep `event-planner-plum-chi.vercel.app` serving forever (1.0.1 binaries only know it).

## Track 4 — Prod catch-up (all gated on "prod")
- [x] Deploy `sync-nyc-events` with the civic filter (2026-09-08).
- [x] Deleted the 58 matching prod rows (2026-09-08; backup in scratchpad).
- [ ] pg_cron syncs: **keep paused** (Chuck, 2026-09-08). Paused since 09-01 for Mapbox spend;
      re-enable SQL is in migration `20260901233732`. Newest prod NYC.gov row is 2026-10-31 —
      revisit before the feed thins out.
- [x] Migrations `20260908180000/190000/200000` applied to prod via Management API (recorded in
      schema_migrations); `match-contacts`, `redeem-phone-invite`, `sync-ticketmaster`,
      `sync-nyc-events` deployed to prod and smoke-tested (2026-09-08).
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
