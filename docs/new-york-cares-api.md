# New York Cares session feed

Undocumented: it is the search XHR behind newyorkcares.org/search (Drupal front, Salesforce data). No auth, no key. Treat as a scrape: identify the client in `User-Agent`, pace requests, and abort on shape change (`feed.ts` checks required keys on the first row).

## Endpoint
`GET https://www.newyorkcares.org/api/search/{page}?variant=full`

- `page` is 1-indexed in the path. 21 rows per page. An **empty `data` array** is the end; there is no total count.
- Omit `html=true` (returns rendered cards). Optional filters: `boroughs[]=Brooklyn`, `start-date=YYYY-MM-DD`, `end-date=YYYY-MM-DD`, `category[]=Food`.
- Response: `[{ success, message, command: "SearchRetrieveAllAnonymous", data: Session[] }]` — note the outer array.

## Feed behaviour
- Lists published sessions ~2 weeks ahead (`Web_Publication_*` window), **including full ones** (`Capacity_Remaining__c` = 0, `Full_Capacity_Boolean__c` = true; ~60% of rows). We skip those; pulled sessions vanish. Either way our copy goes unseen → sweep hides it. ~750 rows / ~36 pages unfiltered (2026-09).
- Per-row = one session (shift). `Project__c` groups sessions of the same project; `IsMultiSession__tl` = the project repeats, not a commitment.
- Times: `Start_DateTime__c` is true UTC (8:45 AM EDT → `12:45:00.000+0000`). `Session_Start_Time__c` is wall-clock with a bogus `Z`; ignore it.
- Borough spelled `The Bronx`; also `Virtual`.
- **No address, no lat/lng, no image.** The detail endpoint (`/api/session/retrieve/{Id}?variant=detail`) has none either; addresses are shown post-signup. See Pins.

## Fields we use
```
Id                              → external_id; project URL = /project/{Id}
Public_Session_Name__c          → title (fallback Name, which has an internal shift suffix)
Description__c + Logistics_Timeline__c → description
Start_DateTime__c               → date
Borough__c                      → borough (normalized)
Location_Name__tl               → venue_name + pin lookup (fallback CommunityPartnerName__tl)
Session_Type__c                 → keep only 'Individual Volunteering'
Status__c                       → keep only 'Published'
Capacity_Remaining__c           → skip when 0
CommitmentRequired__tl, Background_Check_Required__nyc → skip when true
```
Constants: `source='new_york_cares'`, `admission_type='reserve'`, `category='volunteer'`.

## Pins (locate.ts)
1. `partners.json` name → verified street address → `forwardGeocode`. Curated, never overwritten.
2. Else Search Box venue candidates; accept only same borough + ≥60% of the feed name's distinctive tokens in the POI name.
3. Else drop (`geocode_failed`). The run response lists up to 25 failed names; verify and add to `partners.json`.

## Run
- Daily 08:15 UTC via pg_cron `sync-new-york-cares-daily` (created inactive; see migration `20260914120100`).
- Manual: `supabase functions invoke sync-new-york-cares` (`?test=true` = page 1, no sweep).
- Sweep window: run start → +30 days, guarded by `sweepIfSafe`.
