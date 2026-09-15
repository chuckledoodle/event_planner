# NYC.gov Events Calendar API

## Endpoints
- `/discover` — returns ~6 curated/featured events; not useful for bulk sync
- `/search` — full dataset; use this ✓

## Base URL
`https://api.nyc.gov/calendar/search`

## Auth
Header: `Ocp-Apim-Subscription-Key: <key>`

## Query Parameters
| Param | Example | Notes |
|---|---|---|
| `startDate` | `05/21/2026+12:00+AM` | URL-encoded, `MM/DD/YYYY+HH:MM+AM/PM` |
| `endDate` | `05/21/2026+11:59+PM` | Same format |
| `boroughs` | `Mn` | Code string (see mapping below). Omit to get all. |
| `sort` | `DATE` | |
| `agency` | `nyc_gov` | required for full results |
| `categoryOperator` | `OR` | required for full results |
| `pageNumber` | `2` | 1-indexed. **`page` is silently ignored** — always use `pageNumber` |

10 results per page max. **Do not use `URLSearchParams` to build the request URL** — it encodes `+` as `%2B`, breaking the date format. Template the URL string directly.

## Pagination
Response includes `pagination.numPages` — loop `page=1..numPages`.

## Borough Codes (response + query)
| Code | Full name |
|---|---|
| `Mn` | Manhattan |
| `Bk` | Brooklyn |
| `Qn` | Queens |
| `Bx` | Bronx |
| `SI` | Staten Island |

## Response Shape (fields we use)
```
items[].guid         → external_id (UUID, unique per occurrence)
items[].id           → base event ID (same across recurring sequences, not unique alone)
items[].name         → title
items[].desc         → description (contains HTML — strip tags)
items[].shortDesc    → fallback description
items[].startDate    → date (ISO 8601 with TZ offset)
items[].allDay       → skip if true (notices/promotions; startDate is 00:01 local)
items[].location     → venue_name (may be absent; fallback: address)
items[].address      → venue_name fallback
items[].boroughs     → string[] of codes; map first to Borough; event may span multiple
items[].imageUrl     → cover_image_url (optional)
items[].permalink    → external_url
items[].canceled     → skip if true
```

## Cron Sync Strategy
- Fetch all boroughs (no `boroughs` param)
- Date range: today → +60 days
- Paginate all pages
- Skip `canceled: true`
- Upsert on `external_id`, `source = 'nyc_gov'`
- Events with multiple boroughs: use first entry in `boroughs[]`
