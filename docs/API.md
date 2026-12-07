# MileSky REST API (v1)

Base URL: `https://<your-domain>/api/v1`. A machine-readable OpenAPI 3.1 document is served at **`/api/v1/openapi.json`**.

## Conventions

- **Format:** JSON in and out (`Content-Type: application/json`). Dates are `YYYY-MM-DD`; timestamps are ISO 8601 UTC; airports are IATA codes; program ids are `alfursan`, `privilege-club`, `skywards`, `etihad-guest`.
- **Unknown values are `null`**, never `0`. Clients must render them as "Unknown".
- **Auth:** session cookie `ms_session` (HttpOnly), set by `/auth/register` or `/auth/login`. Endpoints marked 🔒 need it; 🛡 needs the admin role.
- **CSRF:** every `POST`/`PUT`/`PATCH`/`DELETE` must come from the site's own origin (`Origin` header or `Sec-Fetch-Site: same-origin`). Signed-in requests must also send `X-CSRF-Token` with the token returned by `/auth/me`, `/auth/login` or `/auth/register`.
- **Errors:** `{"error": {"code": "…", "message": "…", "details"?: […]}}` with the appropriate HTTP status. Common codes: `invalid_json` (400), `auth_required` / `invalid_credentials` (401), `forbidden` / `bad_origin` / `csrf_failed` (403), `not_found` (404), `email_exists` / `limit_reached` (409), `payload_too_large` (413), `validation_failed` / `weak_password` / `unknown_program` (422), `rate_limited` (429, with `Retry-After`), `feature_disabled` / `push_not_configured` (503).
- **Rate limits** (per signed-in user, or per salted, daily-rotated IP hash): search/calendar/explore 30/min · offer details 60/min · auth 10 per 5 min · writes 60/min · AI 15 per 5 min · reads 240/min.

## Search

### `GET /search`

| Param | Example | Notes |
|---|---|---|
| `from` | `JED,RUH` | 1–10 origin airports (required) |
| `to` | `LHR,LGW` · `country:GB` · `region:Europe` · `anywhere` | destination (required). Regions: `Middle East`, `Europe`, `Asia`, `Africa`, `North America`, `South America`, `Oceania` |
| `start`, `end` | `2027-01-01` | departure window, inclusive, up to 365 days (provider limits may be lower) |
| `trip` | `oneway` \| `roundtrip` | default `oneway` |
| `rstart`, `rend` | | return window (round trip) |
| `cabins` | `economy,premium,business,first` | default `economy,business` |
| `pax` | `1`–`9` | seats needed on the same flight |
| `direct` | `1` | direct flights only |
| `maxMiles` | `90000` | per passenger |
| `maxTaxes` | `500` | SAR per passenger |
| `programs` | `alfursan,skywards` | default: all |
| `sort` | `miles` \| `value` \| `duration` \| `date` | default `miles` |

Response:

```json
{
  "query": { "origins": ["JED"], "destination": {"kind": "airports", "codes": ["LHR"]}, "…": "…" },
  "outbound": [AwardOffer],
  "inbound": [AwardOffer],
  "providers": [{ "provider": "seats.aero", "label": "Seats.aero", "state": "ok", "resultCount": 12, "cached": true, "isDemo": false }],
  "hasLiveData": true,
  "totals": { "outbound": 1240, "inbound": 0 },
  "truncated": true,
  "calendar": [{ "date": "2027-01-01", "status": "available", "minMiles": 70000, "seats": 4, "offerId": "…", "isDemo": false }]
}
```

Large searches (regions, "anywhere") are trimmed for clients: `outbound`/`inbound` hold at most 300 offers in the requested sort order, **plus** the best offer of every day and of every program. `totals` gives the full counts, and `calendar` is computed over the full result set.

`AwardOffer`: `id`, `program`, `airlines[]`, `origin`, `destination`, `date`, `cabin`, `milesCost|null`, `taxes{amount,currency}|null`, `seatsRemaining|null`, `direct|null`, `stops|null`, `durationMinutes|null`, `departsAt|null`, `arrivesAt|null`, `flightNumbers[]|null`, `segments[]|null`, `bookingUrl|null`, `source{provider,label,isDemo}`, `lastUpdated|null`.

When no source is configured or reachable, `outbound` is `[]`, `hasLiveData` is `false` and `providers[].state` explains why (`not_configured`, `error`, `circuit_open`, `quota_exhausted`, `disabled`, `unsupported_query`). **Results are never invented.**

### `GET /calendar`
Same parameters as `/search` (one origin, one destination, one cabin recommended). Returns `days: [{date, status: "available"|"limited"|"none"|"unknown", minMiles|null, seats|null, offerId|null, isDemo}]` and `providers`. `unknown` means no source could answer for that day; it is never shown as "none".

### `GET /explore?from=RUH&preset=business`
`from`: 1–5 origin airports. Presets: `balance`, `business`, `cheapest`, `fromSaudi`, `family`, `weekend`, `direct`, `confirmed`. `balance` (miles) and `program` are used by the `balance` preset ("where can my balance take me"). Returns `destinations[]` (with coordinates, best offer, min miles), `origins[]` and `providers`.

### `GET /offers/{id}`
Flight details for an offer id from a search (segments, booking links, source, last update). `404` if the source no longer has it.

### `GET /airports?q=جدة`
Airport lookup in Arabic or English (city, airport name, IATA, country). GCC airports rank first.

### `GET /meta`
Programs (names, colours), airlines, regions, countries and transfer rules for building UIs.

## AI assistant

### `POST /ai/chat`
```json
{ "locale": "ar", "messages": [{ "role": "user", "content": "مقعدين أعمال من جدة إلى أوروبا الشهر القادم" }] }
```
Up to 12 messages, each ≤ 2000 characters. Response: `{ "mode": "llm"|"rules", "answer": "…", "searches": [{ "query", "link", "offers", "total", "providers", "hasLiveData", "isDemo" }] }`. Every claim in `answer` comes from `searches`.

## Account

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /auth/register` | – | `{email, password, name?, locale, consent: true}` → 201, sets cookie, returns `csrfToken`. Password ≥ 10 chars. |
| `POST /auth/login` | – | `{email, password}` → sets cookie. Same error for unknown email and wrong password. |
| `POST /auth/logout` | 🔒 | Ends this session. |
| `GET /auth/me` | – | `{user|null, csrfToken|null, features, env}` |
| `GET /profile` · `PATCH /profile` | 🔒 | Read / update `{name?, locale?, homeAirport?}` |
| `DELETE /profile` | 🔒 | Delete the account and all its data. |
| `GET /profile/export` | 🔒 | Download all personal data as JSON (PDPL). |
| `DELETE /profile/sessions` | 🔒 | Sign out of all devices. |
| `GET /saved-searches` · `POST` · `DELETE /saved-searches/{id}` | 🔒 | `{name, params}` where `params` is a `/search` query string. |

## Radar

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /radar` | 🔒 | Watches + limits + whether push is available. |
| `POST /radar` | 🔒 | `{name, params, channels: ["email"|"push"], frequencyMinutes}` → 201 `{id}`. Frequency is raised to the admin minimum; max watches per user is enforced (409 `limit_reached`). |
| `PATCH /radar/{id}` | 🔒 | `{active?, name?}` (pause/resume, rename) |
| `DELETE /radar/{id}` | 🔒 | Delete (404 for other users' watches). |
| `GET /radar/alerts` | 🔒 | Recent alerts with the matched offer. |
| `GET /push/vapid-key` | – | `{publicKey|null}` |
| `POST /push/subscribe` · `DELETE` | 🔒 | Register / remove a Web Push subscription `{endpoint, keys{p256dh, auth}}`. |

## Wallet

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /wallet` | 🔒 | `{items: [{programId, balance, expiresOn|null, note|null, updatedAt}]}` |
| `PUT /wallet` | 🔒 | Upsert `{programId, balance, expiresOn?, note?}`. Balances are entered by the user; MileSky never connects to airline accounts. |
| `DELETE /wallet/{programId}` | 🔒 | Remove a balance. |
| `GET /wallet/transfer-partners` | – | Verified bank → airline transfer rules (ratio, source, verification date). |

## Seats.aero OAuth (enabled after Seats.aero approves the app)

`GET /oauth/seats-aero/start` 🔒 → redirect to Seats.aero · `GET /oauth/seats-aero/callback` 🔒 → stores encrypted tokens · `DELETE /oauth/seats-aero/callback` 🔒 → disconnect.

## Status

### `GET /status`
Public service status: database, cache, queue, email, push, AI, and each data source (`operational`, `not_configured`, `degraded`, `down`) with quota usage, plus the maintenance banner.

## Admin 🛡

All under `/admin/…`; every mutation is written to the audit log.

| Method | Path | Purpose |
|---|---|---|
| GET | `overview` | Users, searches and errors (24h), active watches, alerts, API usage (today / 14 days), providers with health, breaker and quota |
| GET | `users?q=` | Search users |
| POST | `users/{id}` | `{role?, disabled?}` |
| GET / PUT | `settings` | Feature flags, provider settings (enable/kill switch, anonymous access, region search, max window), program toggles, radar limits, cache TTL, maintenance banner |
| GET | `errors` · `alerts` · `audit` · `usage` | Recent search errors, alerts, audit log, API usage |
| GET / PUT | `airports` · `airlines` | Display-name overrides |
| GET / PUT | `transfers` · POST `transfers/delete` | Verified bank transfer rules (each needs a source URL and verification date) |
| POST | `providers/reset` | `{provider}` reset its circuit breaker |
| POST | `cache/purge` | Clear cached search results |
