# Ticketmaster Discovery API

## Endpoint
`GET https://app.ticketmaster.com/discovery/v2/events.json`

## Auth
Query param: `apikey=<key>` — env var: `TICKETMASTER_API_KEY`

## NYC Query Params
| Param | Value |
|---|---|
| `city` | `New York` |
| `stateCode` | `NY` |
| `countryCode` | `US` |
| `startDateTime` | `YYYY-MM-DDTHH:mm:ssZ` — **no milliseconds** (strip with `.split('.')[0] + 'Z'`) |
| `endDateTime` | ISO 8601 |
| `size` | `200` (max useful page size) |
| `page` | 0-indexed |
| `sort` | `date,asc` |

URLSearchParams is safe here — ISO 8601 dates don't use literal `+`.

## Pagination
- `page.totalPages` in response — use to loop
- **Deep paging limit**: `size × page` must be < 1000 → max 5 pages at size=200 (1000 events)

## Borough Mapping (from `_embedded.venues[0].postalCode`)
| Zip prefix | Borough |
|---|---|
| 100, 101, 102 | Manhattan |
| 104 | Bronx |
| 103 | Staten Island |
| 112 | Brooklyn |
| 113, 114, 116 | Queens |

## Response Shape (fields we use)
```
id                              → external_id
name                            → title
url                             → external_url
dates.start.dateTime            → date (prefer; ISO 8601 with TZ)
dates.start.dateTime absent     → skip (timeTBA = time not posted yet; noSpecificTime = timed-entry attraction)
dates.start.dateTBD / dateTBA   → skip if true
dates.status.code               → skip if 'canceled'
images[].url / ratio / width    → cover_image_url (prefer 16_9, largest width)
_embedded.venues[0].name        → venue_name
_embedded.venues[0].address.line1 → venue_name fallback
_embedded.venues[0].postalCode  → used to derive borough
```

## Sync Strategy
- Date range: today → +60 days
- Max 5 pages (1000 events) per run
- Skip `canceled` status and TBD/TBA dates
- Skip ticket products: `dates.spanMultipleDays: true` OR title matches season ticket / membership / ticket plan / parking / suite / presale / deposit (`isTicketProductListing`). These are memberships and passes listed as events (Rangers season tickets, 2026-09).
- Upsert on `source,external_id` (`source = 'ticketmaster'`)
- `borough` is null when zip is missing or unrecognized
