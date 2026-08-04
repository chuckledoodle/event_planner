# RLS Audit — Phase 0

Findings from auditing every RLS policy against the "malicious client can call anything" threat model. This is the security prep before the client (mobile + web SPA) talks to Supabase directly.

**Status:** findings enumerated. Fixes not applied yet.

## Threat model

Post-migration: no server sits between the client and Supabase for most operations. Anything a user's device can query, they can query with hand-crafted SQL. RLS is the only line of defense against:
- Reading other users' data
- Modifying rows that aren't yours
- Impersonating server-side actors (crons, admin flows)
- Enumerating tokens/secrets

## Scope

Tables audited: `users`, `events`, `event_interests`, `friendships`, `invite_links`, `series`, `storage.objects` (avatars bucket).

Table `fof_allowlist` was dropped in migration `20260530013554` — schema.sql still shows it but it does not exist in the DB. **Action:** regenerate `schema.sql` from live prod, or annotate the file that migrations are authoritative.

Three code paths currently use the **admin client** (bypasses RLS). These operations can't move to direct client access:
- `profile/actions.ts:27` — avatar upload
- `explore/page.tsx:54` + `lib/friend-graph.ts:36` — FoF graph traversal
- `friends/[id]/page.tsx:147` — mutual friends between me and a stranger

Each will become an Edge Function or a `SECURITY DEFINER` Postgres function.

## Findings by severity

### 🚨 Critical — must fix before client-direct access

#### C1. `invite_links` SELECT is world-readable
```sql
create policy "Users can read any invite link by token"
  on public.invite_links for select
  using (auth.uid() is not null);
```
Any authenticated user can enumerate every invite token in the database, then use them to auto-friend every user. Exploit is one line: `supabase.from('invite_links').select('token, user_id')`.

**Fix:** restrict SELECT to owner-only, and expose invite redemption via a `SECURITY DEFINER` Postgres function:
```sql
create policy "Users can read their own invite link"
  on public.invite_links for select
  using (auth.uid() = user_id);

create function public.redeem_invite_link(invite_token uuid)
  returns uuid  -- returns the inviter's user_id
  language sql security definer set search_path = ''
as $$
  select user_id from public.invite_links where token = invite_token;
$$;
```

#### C2. `storage.objects` avatars bucket lets anyone overwrite anyone's avatar
```sql
create policy "Authenticated users can upload to avatars" ... using (bucket_id = 'avatars');
create policy "Authenticated users can update avatars" ... using (bucket_id = 'avatars');
```
No path restriction — any authenticated user can upload to `${otherUserId}/avatar` or overwrite it. Currently mitigated because the app uses the admin client, but the policies are exploitable if anyone constructs a direct upload from the client.

**Fix:** restrict paths to `${auth.uid()}/*`:
```sql
create policy "Users can upload to their own avatar folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update their own avatar folder"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
```
Also verify: is the `avatars` bucket public (needed for `getPublicUrl` to work without a signed URL)? If not, add a SELECT policy for authenticated reads.

#### C3. `events` UPDATE has no `with check` — can disown or spoof source
```sql
create policy "Users can update their own events"
  on public.events for update
  using (auth.uid() = created_by);
```
Missing `with check` — user can update their own event and set `created_by = null` (disowning it) or `source = 'ticketmaster'` (spoofing an imported event). Also on INSERT, `with check (auth.uid() = created_by)` doesn't restrict `source` — a malicious user could insert with `source = 'nyc_gov'`, contaminating the feed.

**Fix:**
```sql
drop policy "Users can create events" on public.events;
create policy "Users can create events"
  on public.events for insert
  with check (
    auth.uid() = created_by
    and source = 'user_created'
  );

drop policy "Users can update their own events" on public.events;
create policy "Users can update their own events"
  on public.events for update
  using (auth.uid() = created_by)
  with check (
    auth.uid() = created_by
    and source = 'user_created'
  );
```
Note: Edge Functions running crons use the service role and bypass this — they can still insert `nyc_gov` / `ticketmaster` rows.

#### C4. `friendships` UPDATE has no `with check`
```sql
create policy "Addressee can accept or decline"
  on public.friendships for update
  using (auth.uid() = addressee_id);
```
Addressee can update the row (intended: change status to `accepted`), but nothing stops them from also changing `requester_id`, `addressee_id`, or reverting status. Reassigning could hijack a friendship (`{ me, X } → { me, Y }`).

**Fix:** add `with check` clamping the immutable columns:
```sql
drop policy "Addressee can accept or decline" on public.friendships;
create policy "Addressee can accept or decline"
  on public.friendships for update
  using (auth.uid() = addressee_id)
  with check (
    auth.uid() = addressee_id
    and status in ('pending', 'accepted')
  );
```
This isn't fully airtight (they could still flip status back to pending), but blocks the reassignment attack. A trigger is the cleaner solution if you want fully immutable PK/FK columns — worth adding in a follow-up.

### ⚠️ Medium — tighten before shipping

#### M1. `series` UPDATE missing `with check`
Same shape as C3 events. Fix:
```sql
drop policy "Users can update their own series" on public.series;
create policy "Users can update their own series"
  on public.series for update
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);
```

#### M2. `users` UPDATE is column-blind
```sql
create policy "Users can update their own profile"
  on public.users for update
  using (auth.uid() = id);
```
No `with check` (so they could change `id` — blocked by FK anyway, but should be explicit). Also no column restriction — currently a user can update their own `is_bridge` value, which is intended (self-serve FoF opt-in). But if we ever add server-only columns (e.g., `is_verified`, `is_admin`), we'd need column-level protection.

**Fix (defensive):**
```sql
drop policy "Users can update their own profile" on public.users;
create policy "Users can update their own profile"
  on public.users for update
  using (auth.uid() = id)
  with check (auth.uid() = id);
```
Consider column grants (`revoke update (email) on public.users from authenticated`) if `email` shouldn't be user-editable — currently the app doesn't offer this, but the policy allows it.

#### M3. Missing account deletion
Apple 5.1.1(v) requires in-app account deletion. Currently there is no policy or code path for a user to delete themselves. Cannot be a client-side call (deleting `auth.users` requires service role).

**Fix:** Edge Function `delete-my-account` that:
1. Verifies caller JWT
2. Uses service role to `auth.admin.deleteUser(userId)`
3. Cascade deletes propagate via existing FKs (`users`, `events` via `set null`, `event_interests`, `friendships`, `invite_links`)

Add in Phase 3 alongside the Profile screen.

#### M4. Admin-only cross-user queries need Postgres functions
Two operations currently rely on the admin client and won't work from a mobile client:
- `getFriendAndFofUserIds` (`lib/friend-graph.ts`) — needs to see friends' friendships
- Mutual friends between me and a stranger (`friends/[id]/page.tsx`) — needs to see the target's friendships

**Fix:** implement as `SECURITY DEFINER` Postgres functions. They can access data that RLS hides, but only return exactly what we want (IDs, not the full friendship rows). Sketch:
```sql
create function public.get_friend_and_fof_user_ids()
  returns table(friend_id uuid, fof_id uuid, is_direct_friend boolean)
  language plpgsql security definer set search_path = ''
as $$ ... $$;

create function public.get_mutual_friends(target_user_id uuid)
  returns table(user_id uuid)
  language plpgsql security definer set search_path = ''
as $$ ... $$;
```
These get built in Phase 1 alongside Edge Function migration.

### 📝 Notes — intentional but worth documenting

#### N1. All authenticated users can read all `event_interests`
Currently intentional — attendee lists on event detail pages show who's going. But this means every RSVP by every user is visible to any authenticated client. Consider whether to keep this or restrict to "friends only" post-launch.

#### N2. All authenticated users can read all `users`
Also intentional (`Authenticated users can read all profiles`). Needed for friend search, mutual friend display, event attendee names/photos. But note: a client can enumerate `SELECT id, email, name, bio, profile_photo_url FROM users` and dump the entire user base.

Consider: is `email` supposed to be searchable by anyone? Your friend search uses email. Alternative: hide `email` and use a `search_user_by_email` `SECURITY DEFINER` function that returns id + name only.

#### N3. All authenticated users can read all events
Intentional — the entire app is event discovery. Correct behavior.

## Recommended fix migration

One migration file addresses all Critical + Medium items. Draft as `supabase/migrations/<timestamp>_rls_hardening_for_client_direct_access.sql`. Structure:

1. `invite_links`: restrict SELECT + add `redeem_invite_link` function
2. `storage.objects`: replace avatar policies with path-scoped versions
3. `events`: recreate INSERT + UPDATE with source clamp and `with check`
4. `friendships`: recreate UPDATE with `with check`
5. `series`: recreate UPDATE with `with check`
6. `users`: recreate UPDATE with `with check`

Postgres functions (`redeem_invite_link`, `get_friend_and_fof_user_ids`, `get_mutual_friends`) can land in the same migration or a follow-up — they're additive.

Account deletion Edge Function is separate work in Phase 1/3.

## Verification approach

After applying the migration to dev:
1. Sign in as user A
2. Try each of these from the browser console (should all fail with "new row violates row-level security policy" or return empty):
   - Read another user's invite token
   - Upload to `${otherUserId}/avatar` in the avatars bucket
   - Insert an event with `source = 'ticketmaster'`
   - Update your own event to change `created_by` to another user
   - Update a friendship to swap `requester_id`
3. Confirm legitimate flows still work:
   - Sign in flow
   - Send friend request, accept it
   - Create an event
   - RSVP to an event
   - Redeem an invite link via the new function

## Effort estimate

- Draft migration: ~2 hours
- Write Postgres functions (`redeem_invite_link`, `get_friend_and_fof_user_ids`, `get_mutual_friends`): ~4 hours
- Verify all fixes on dev: ~2 hours
- Apply to prod, verify: ~1 hour
- **Total: ~1 day** (well within the 3–5 day Phase 0 budget)

Account deletion Edge Function pushed to Phase 3 (design with Profile screen).

## Follow-up items (post-Phase 0)

- Rewrite `schema.sql` from live prod DB, or delete it and rely on migrations
- Column-level grants (or trigger) on `friendships` to make `requester_id`/`addressee_id` fully immutable
- Consider hiding `users.email` behind a function-based search
- Add tests: at least one negative test per Critical finding, to lock in that the policy actually blocks the exploit

## Gotchas discovered later

### RETURNING requires SELECT permission (Supabase Storage)

**Symptom:** `INSERT` into an RLS-enabled table fails with `new row violates row-level security policy` even when the INSERT policy's `WITH CHECK` clearly permits the row.

**Root cause:** Supabase's Storage service uploads via `INSERT ... RETURNING *`. Postgres requires SELECT permission on any row returned by `RETURNING`, so a missing SELECT policy blocks the whole statement — but the error message points at the INSERT step, not SELECT. Any RLS-enabled table where you write with `RETURNING` needs a matching SELECT policy.

**Fix applied:** migration `20260804170000_avatars_bucket_add_select_policy.sql` added SELECT policies on `storage.objects` (avatars-scoped) and `storage.buckets` (all). Uploads then worked.

**General rule:** if you write custom INSERT/UPDATE policies on any Supabase table, add a matching SELECT policy for the same rows. Cheap to include, avoids this trap forever.

### storage.buckets needs a SELECT policy

The Storage service does bucket-metadata lookups against `storage.buckets`. If no SELECT policy allows the caller to see the bucket, the service treats it as non-existent and rejects operations with confusing errors. Adding `create policy "..." on storage.buckets for select using (true)` is safe (bucket rows only contain public config).

### Debugging playbook for RLS-adjacent 403s

When a Supabase request fails with 403 / `new row violates row-level security policy`:

1. **Check Supabase server logs first** — `https://supabase.com/dashboard/project/<ref>/logs/postgres-logs` (or `/logs/storage-logs`, `/logs/api-logs`). The log shows the actual SQL Postgres ran + the exact failure. Do this **before** any client-side hypothesis.

2. **Nuclear isolation test:** if RLS is the suspected culprit:
   ```sql
   create policy "__debug" on <table> for all to public using (true) with check (true);
   ```
   - Works → your policies' expressions or role scope are wrong; narrow from there.
   - Fails → not RLS. Look at bucket/table constraints, triggers, or service-layer checks.

3. **`FOR ALL` covers all operations.** If `FOR ALL` works but scoped `FOR INSERT/UPDATE` policies don't, you're missing SELECT or DELETE — RLS applies per operation, and RETURNING pulls in SELECT.

4. **Never iterate on the same error twice.** If you paste the same failure output back at me without adding new instrumentation, we're wasting round trips. Change the diagnostic or step back to first principles.
