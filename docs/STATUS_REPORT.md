# MileSky 1.0.0 — status report

Date: 2026-12-07 · Branch: `claude/sweet-cori-liyspm`

## Summary

The product is built, tested and deployable. Everything that can run without third-party credentials has been run end to end in the real Cloudflare Workers runtime (local `wrangler dev`), including the cron → queue → alert pipeline. **Live award data is not yet available because it needs a Seats.aero key (and confirmation that your plan allows public display).** Until then the production build shows a clear "source not configured" state and never invents results. Nothing has been deployed to Cloudflare yet; that needs your account and approval.

## Requirement checklist

Legend: ✅ done and verified · 🟡 done, needs credentials/approval to verify live · ⏳ not done (planned)

### Identity and design
| Item | Status |
|---|---|
| Name, slogans (ar/en), version 1.0.0, developer and founder credits | ✅ footer, metadata, manifest |
| Original logo (SVG mark + wordmark), PWA icons incl. maskable | ✅ |
| Colours Navy `#081C35`, Sky `#48B9FF`, Light `#F5F7FA`, White; light/dark/system | ✅ |
| Arabic default + English, correct RTL/LTR, hreflang | ✅ |
| Mobile-first, bottom navigation, skeletons, empty states | ✅ |
| WCAG 2.2 AA | ✅ Lighthouse accessibility 100 on every page; keyboard-operable combobox; status by text and colour. A manual screen-reader audit (VoiceOver/TalkBack) is still recommended. |

### Data engine
| Item | Status |
|---|---|
| Multi-provider engine, Unified Flight Schema, Unknown ≠ 0 | ✅ |
| Programs: AlFursan, Privilege Club, Skywards, Etihad Guest | ✅ |
| Seats.aero provider, server-side key | 🟡 tested against mocked responses; needs `SEATS_AERO_API_KEY` for a live check (fields to verify in `docs/DATA_SOURCES.md`) |
| Seats.aero OAuth | 🟡 implemented behind a flag; needs Seats.aero app approval and endpoints |
| Caching, retry with backoff, circuit breaker, daily quota, request de-duplication | ✅ |
| Demo data only in development, always labelled | ✅ impossible when `APP_ENV=production` (tested) |
| Large-result protection | ✅ search responses trimmed to 300 offers plus best per day/program; calendar computed server-side over the full set |

### Features
| Item | Status |
|---|---|
| Search: multi-origin; airports/city/country/region/anywhere; one-way/round-trip; 7–365-day windows; passengers; 4 cabins; direct; max miles; max taxes; program comparison; sorting; share; saved searches; GCC first | ✅ |
| Calendar (available / limited / none / unknown) | ✅ |
| Radar: email + Web Push, de-duplicated, cron + queue | ✅ pipeline verified locally; 🟡 delivery needs `RESEND_API_KEY` / VAPID keys |
| Radar: Telegram | ⏳ notifier interface ready; needs a bot and linking flow |
| Explore: 8 presets + map | ✅ |
| Wallet: manual entry, gap, expiry reminders, verified transfers only | ✅ (no transfer rules are preloaded; admins add verified ones) |
| Calculator with visible assumptions, source and date | ✅ |
| AI assistant (ar/en), grounded in real results | ✅ rule-based mode works without a key; 🟡 Claude mode tested with a mocked API, needs `ANTHROPIC_API_KEY` + `AI_MODEL` |
| Accounts: register, login, logout everywhere, password reset, profile, export, delete | ✅ (reset emails need Resend) |
| Email address verification at sign-up | ⏳ |
| Pages: Home, Search, Results, Flight details, Calendar, Explore, Radar, Wallet, Calculator, AI, Profile, Settings, Help, Privacy, Terms, Admin, Status | ✅ (plus Login, Register, Forgot/Reset password) |
| Admin: users, sources, API calls, quotas, airports/airlines, alerts, errors, cache, stats, feature flags, source permissions, kill switch, audit log | ✅ |
| PWA (installable on iOS and Android, offline page) | ✅ |
| Documented REST API + OpenAPI 3.1 | ✅ `docs/API.md`, `/api/v1/openapi.json` |

### Security and privacy
| Item | Status |
|---|---|
| Validation (zod), rate limiting, CSP and security headers, XSS/CSRF/SQLi protections | ✅ covered by integration tests (CSRF, origin, ownership, admin) |
| No airline passwords, no unnecessary data, PDPL retention, export, deletion, consent | ✅ |
| Legal texts (ar/en) | ✅ drafted to match actual data handling; needs review by a Saudi-qualified lawyer |

## Verification performed

| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | ✅ 0 errors |
| ESLint | ✅ 0 errors (warnings only: intentional loading-state updates in effects) |
| Unit + integration tests (Vitest) | ✅ 84 passed, 14 files |
| Playwright E2E (Pixel 7 Arabic + desktop English), on `next dev` **and** on the Workers build | ✅ 12/12, failing on any console error |
| `next build` + `opennextjs-cloudflare build` + `wrangler deploy --dry-run` | ✅ Worker 1.66 MB gzipped (below the 3 MB free-plan limit) |
| Cron + queue in the Workers runtime | ✅ dispatch → queue consumer → search → alert → email (skipped without key, address masked in logs) |

### Lighthouse (real runs, Lighthouse 13.7, mobile preset with simulated throttling, production Worker build served locally)

Median of 3 runs per page. Desktop preset: 100/100/100/100 on home, search, explore and calendar.

LIGHTHOUSE_TABLE

Notes:
- SEO below 100 on `/profile`, `/admin` and `/reset-password` is deliberate: these private pages are excluded from indexing (`robots.txt` / `noindex`), which Lighthouse counts against SEO.
- Scores were measured on a shared build container, where TBT varies ±100 ms between identical runs. Re-measure on the production domain after deploy; Cloudflare's edge usually lowers TTFB further.
- Bugs found and fixed through these runs: the search results header and demo notice now render on the server (LCP 5.4 s → 1.1 s); a footer layout shift (CLS 0.15 → 0); `startTransition` for result rendering (TBT −50%); "anywhere" searches sending 5.4 MB of JSON (now 329 KB).

## Bugs found during end-to-end testing (fixed)
- An effect whose arrow function implicitly returned a Promise (Chromium's `scrollIntoView` now returns one) crashed the assistant page.
- The Arabic intent parser missed "الى لندن" (normalisation turned the preposition into "الي" and a clitic strip broke "لندن"). Cities now map to all their airports (London → LHR, LGW, …).
- Duplicate React keys in the calculator; the results subtitle printed `region:Europe` raw; demo `lastUpdated` pointed to the flight date (a future time).

## What you need to provide

See the "Configuration" table in `README.md` and `docs/DATA_SOURCES.md`. In short: a Cloudflare account and domain; a Seats.aero key (and commercial-use confirmation); a Resend key with a verified domain; VAPID keys (`node scripts/gen-vapid.mjs`); optionally an Anthropic API key and the model id for the assistant; `ADMIN_EMAILS`; `NEXT_PUBLIC_CONTACT_EMAIL`.
