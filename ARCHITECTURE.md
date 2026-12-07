# MileSky architecture

## 1. Runtime topology

```
Browser (PWA, ar/en, RTL/LTR)
   │  HTML / RSC / JSON (same origin, strict CSP)
   ▼
Cloudflare Worker  ── worker.ts
   ├─ fetch()      → OpenNext handler → Next.js App Router (pages + /api/v1 route handlers)
   ├─ scheduled()  → */30 * * * *  : Radar dispatch  (src/lib/jobs/maintenance.ts → runRadarTick)
   │                 17 3 * * *    : daily maintenance (sessions, log retention, wallet reminders)
   └─ queue()      → milesky-radar : one Radar watch per message (retry with backoff → DLQ)
        │
        ├─ D1  (DB)               users, sessions, watches, alerts, wallet, settings, logs, audit
        ├─ KV  (CACHE)            search cache, rate limits, circuit breakers, quotas, reminder dedup
        ├─ KV  (NEXT_INC_CACHE_KV) Next.js incremental cache
        └─ outbound HTTPS         Seats.aero Partner API, Resend, Web Push services, Claude API
```

`src/lib/context.ts` builds one `AppContext` (config, D1, KV, queue, fetch, clock, waitUntil) per request or job. The same code paths run in the Worker, in `next dev` (bindings emulated by Wrangler) and in tests (in-memory D1 shim + `MemoryKV`).

## 2. Unified Flight Schema

`src/lib/domain/schema.ts` defines the provider-independent model used everywhere (API, UI, Radar, AI):

- `SearchQuery`: origins (1–10 airports), destination (`airports` \| `country` \| `region` \| `anywhere`), trip type, date window(s), cabins, passengers, direct-only, max miles, max taxes (SAR), programs, sort.
- `AwardOffer`: program, airlines, route, date, cabin, `milesCost`, `taxes {amount, currency}`, `seatsRemaining`, `direct`, `stops`, duration, times, segments, booking URL, **`source {provider, label, isDemo}`**, `lastUpdated`.
- `ProviderOutcome`: per-source state (`ok`, `not_configured`, `disabled`, `error`, `circuit_open`, `quota_exhausted`, `unsupported_query`), result count, cache flag.

**Unknown is never zero.** Every field a source may not provide is nullable. The UI formatters (`src/components/format.ts`) render `null` as "Unknown / غير معروف". Sorting puts unknowns last, and filters (max miles/taxes) never treat an unknown value as passing.

## 3. Provider engine

```
SearchQuery ─► engine/search.ts runSearch()
                 ├─ resolveDestination()  (region/country → provider-level params)
                 ├─ searchProviders()  for each registered provider, in parallel:
                 │     enabled? (admin kill switch) → anonymous allowed? → configured?
                 │     → supported programs? → window ≤ limit? → KV cache hit?
                 │     → circuit breaker closed? → daily quota available?
                 │     → in-flight dedup → withRetry(provider.search) → cache (default 15 min)
                 ├─ filterOffers()  (origins, destination, cabins, seats ≥ pax, direct, max miles/taxes)
                 └─ sortOffers()    (miles | value | duration | date; unknowns last)
```

- **Interface** (`src/lib/providers/types.ts`): `search`, `details`, `health`, `supportedPrograms`, `estimateCalls`, `maxWindowDays`, `isDemo`. Adding a source means implementing this interface and registering it in `providers/registry.ts`.
- **Seats.aero** (`providers/seatsaero/`): typed client with zod-validated responses, `Partner-Authorization` API key or OAuth bearer token (tokens encrypted at rest with AES-GCM), mapping into the unified schema, `/trips/{id}` for flight details. Keys never leave the server.
- **Demo** (`providers/demo/`): deterministic synthetic availability, registered **only** when `APP_ENV` is not `production` and `DEMO_DATA=true`. Every offer carries `source.isDemo = true` and the UI labels it.
- **Resilience** (`src/lib/infra/resilience.ts`): exponential backoff with full jitter (honours `Retry-After`), a KV-backed circuit breaker (5 failures → open for 2 min → half-open; only 5xx/429/network errors count), a daily call quota per provider, and in-flight request de-duplication.
- **Admin controls**: per-provider enable/disable (kill switch), anonymous access, region search, max window, per-program enable, quota and cache TTL, all stored in D1 `settings` and cached in KV.

## 4. Web application

- **Routing:** `src/app/[locale]/…` with `ar` (default, RTL) and `en` (LTR). `/` redirects to `/ar`. Pages are statically prerendered where possible. The search page is server-rendered so its title and query summary arrive with the HTML (fast LCP); results are fetched on the client from `/api/v1/search`.
- **Client bundles** import only client-safe modules (`lib/domain/constants`, `lib/i18n/format`, `lib/wallet/core`) to keep zod, airport data and the other locale's dictionary out of the browser.
- **State updates** after network responses use `startTransition`, so large result renders stay interruptible (low TBT/INP).
- **PWA:** `manifest.webmanifest`, `public/sw.js` (offline page and static asset cache; API responses are never cached), maskable icons, install prompt in Settings.
- **Design system:** CSS variables for Navy `#081C35`, Sky `#48B9FF`, Light `#F5F7FA`, White; light/dark/system themes; IBM Plex Sans Arabic self-hosted; logical CSS properties for RTL; skeletons and empty states; bottom navigation on mobile.
- **Accessibility:** semantic landmarks, skip link, WAI-ARIA combobox for airports, calendar status conveyed by text plus colour, focus-visible styles, 44px targets, `prefers-reduced-motion`.

## 5. Security

| Concern | Control |
|---|---|
| AuthN | Email + password (PBKDF2-HMAC-SHA256, 100k iterations, Workers maximum), random session tokens stored as SHA-256 hashes, HttpOnly + SameSite=Lax + Secure cookies, "log out everywhere". |
| CSRF | Every mutating request must pass an Origin/`Sec-Fetch-Site` check; signed-in requests also need the per-session `X-CSRF-Token`. |
| XSS | React escaping, strict CSP (`default-src 'self'`, no third-party origins, `object-src 'none'`, `frame-ancestors 'none'`), HTML escaping in emails. |
| SQL injection | Only parameterised D1 statements (`lib/db/util.ts`). |
| Input validation | zod schemas for every query/body; bounded sizes (search window, origins, message lengths). |
| Rate limiting | KV fixed-window limits per user or salted, daily-rotated IP hash (search 30/min, auth 10/5 min, AI 15/5 min, …). |
| Secrets | Wrangler secrets only; never sent to the client; redacted from logs and errors. |
| Headers | HSTS (prod), nosniff, `X-Frame-Options: DENY`, strict Referrer-Policy, restrictive Permissions-Policy, COOP. |
| Admin | Role check on every admin call; every mutation written to `audit_log`. |
| Outbound | `global_fetch_strictly_public` compatibility flag. |

## 6. Privacy (PDPL)

- **Data minimisation:** no airline credentials, no payment data, no tracking or third-party analytics. The wallet holds manual balances only (signed-out users keep them in `localStorage`).
- **Retention** (daily cron): expired sessions purged; `search_log` 30 days; `audit_log` 365 days; Radar alerts 400 days (they double as de-duplication fingerprints).
- **Rights:** profile JSON export (`GET /api/v1/profile/export`) and account deletion (`DELETE /api/v1/profile`, cascades to all user rows).
- **Consent:** explicit consent checkbox at registration; privacy policy at `/ar/privacy`.
- Logs mask email addresses.

## 7. Radar (alerts)

1. A cron tick selects due, active watches (at most 50 per tick, and no more than 80% of the provider's remaining daily quota) and enqueues `{kind: "check_watch", watchId}`.
2. The queue consumer runs the watch's `SearchQuery` through the same engine, compares with previous alerts (fingerprint = program, route, date, cabin and miles; a D1 UNIQUE constraint guarantees each fires once), records new availability or price drops and notifies through the watch's channels (email via Resend, Web Push via VAPID). The Telegram notifier interface exists; channel UI is pending a bot.
3. Source errors are stored on the watch (`last_error`) and retried on the normal schedule, so a failing provider cannot cause a hot retry loop. Unexpected exceptions retry with backoff and finally go to the dead-letter queue.

## 8. AI assistant

`src/lib/ai/assistant.ts`:

- **LLM mode** (when `ANTHROPIC_API_KEY` and `AI_MODEL` are set): a manual Claude tool-use loop with two strict tools, `search_award_flights` (validated with zod; window ≤ 60 days; at most 3 searches per turn) and `find_airports`. The system prompt forbids stating any availability, price or date that did not come from a tool result. Requests use low effort and server-side fallbacks. Refusals, `pause_turn` and tool errors (`is_error`) are handled explicitly.
- **Rules mode** (no key, or any API failure): `intent.ts` parses Arabic/English requests (cities, IATA codes, regions, cabins, passengers, relative dates, budgets, programs), runs one real search and summarises it from a template.
- **Grounding in the UI:** every answer is shown with the searches it used, rendered as standard offer cards with source labels.

## 9. Testing

- `tests/unit`: query parsing, engine filtering/sorting, calendar, resilience, Seats.aero mapping, wallet/calculator maths, Web Push crypto, intent parser, search-form ↔ URL state.
- `tests/integration`: Seats.aero provider against mocked upstream, real route handlers against an in-memory D1 with the real migrations (auth, CSRF, wallet, radar isolation, search, admin), the assistant (rules mode and a mocked Claude tool loop), maintenance jobs.
- `e2e/`: Playwright on mobile (Arabic) and desktop (English), failing on any browser console error.
