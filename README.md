# MileSky — مايل سكاي

**Your Miles. More Possibilities. — أميالك.. آفاق بلا حدود.**

MileSky is a Saudi-first award-flight platform. Search award seats across **Saudia AlFursan, Qatar Airways Privilege Club, Emirates Skywards and Etihad Guest**, see a seat calendar, get Radar alerts when seats open up, track balances in a manual wallet, compare cash vs. miles, and ask a bilingual AI assistant grounded in real search results.

Version 1.0.0 · Developer: Random Selection (RS) · Founder: abu00salman

> **Trust rules built into the code:** results come only from licensed data sources; nothing is invented. Values a source does not provide are shown as **"Unknown" / «غير معروف»**, never 0. Demo data exists only in development and is always labelled. MileSky never asks for airline-account passwords.

---

## ما هو مايل سكاي؟ (عربي)

منصة سعودية للبحث عن مقاعد المكافآت بالأميال في برامج الفرسان وامتياز وسكاي واردز وضيف الاتحاد. تشمل:
- **البحث**: عدة مطارات مغادرة، وجهة بالمطار أو الدولة أو القارة أو «أي مكان»، ذهاب أو ذهاب وعودة، نوافذ مرنة حتى 365 يومًا، أربع درجات سفر، رحلات مباشرة، حد للأميال والضرائب، مقارنة البرامج، الترتيب، المشاركة، حفظ البحث. مطارات الخليج تظهر أولًا.
- **التقويم**: أخضر (متاح)، برتقالي (محدود)، رمادي (غير متاح)، ومخطط (غير معروف).
- **الرادار**: تنبيهات بالبريد وإشعارات المتصفح، بدون تكرار، وجاهز لتيليجرام.
- **استكشف**: 8 قوالب جاهزة وخريطة.
- **المحفظة**: إدخال يدوي فقط، وحساب الفجوة، وتذكير بانتهاء الصلاحية، وتحويلات البنوك الموثّقة فقط.
- **الحاسبة**: الافتراضات ومصدرها وتاريخها ظاهرة دائمًا.
- **المساعد الذكي**: بالعربية والإنجليزية، يعتمد على نتائج بحث حقيقية فقط، مع وضع احتياطي يعمل دون نموذج ذكاء اصطناعي.
- العربية افتراضيًا مع الإنجليزية، الوضع الفاتح والداكن، تطبيق قابل للتثبيت (PWA)، ولوحة إدارة كاملة.

---

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4 |
| Runtime | Cloudflare Workers via `@opennextjs/cloudflare` |
| Data | D1 (SQLite), KV (cache, rate limits, breaker state), Queues (Radar), Cron Triggers |
| Validation | zod 4 |
| AI | Claude API via `@anthropic-ai/sdk` (optional) + built-in rule-based parser |
| Email / Push | Resend (HTTP API) / Web Push (VAPID, implemented with WebCrypto) |
| Tests | Vitest (unit + integration with an in-memory D1 shim), Playwright (E2E) |

See [ARCHITECTURE.md](ARCHITECTURE.md) for the design, [docs/API.md](docs/API.md) for the REST API, [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for sources, licences and credentials, [docs/STATUS_REPORT.md](docs/STATUS_REPORT.md) for what is complete and what is not, and [ROADMAP.md](ROADMAP.md).

---

## Quick start (local, with labelled demo data)

Requirements: Node.js ≥ 22.13.

```bash
npm ci
cp .dev.vars.example .dev.vars          # APP_ENV=development, DEMO_DATA=true
# set SESSION_SECRET in .dev.vars to a random value: openssl rand -hex 32
npm run db:migrate:local                # applies migrations/ to the local D1
npm run dev                             # http://localhost:3000 → /ar
```

`next dev` gets the D1/KV/Queue bindings through Wrangler's local emulation (`initOpenNextCloudflareForDev`). Register with an address listed in `ADMIN_EMAILS` to get the admin dashboard at `/ar/admin`.

To run the production Worker locally (the same bundle that is deployed):

```bash
npm run cf:build
npx wrangler dev --port 8787 --test-scheduled
curl "http://localhost:8787/__scheduled?cron=*/30+*+*+*+*"   # Radar dispatch
curl "http://localhost:8787/__scheduled?cron=17+3+*+*+*"     # daily maintenance
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Next.js dev server with Cloudflare bindings |
| `npm run build` | Next.js production build |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit + integration tests (Vitest) |
| `npm run test:e2e -- --trace off` | Playwright E2E (starts `npm run dev` unless `E2E_BASE_URL` is set) |
| `npm run cf:build` | OpenNext build → `.open-next/` |
| `npm run cf:preview` | Build + run in the Workers runtime locally |
| `npm run cf:deploy` | Build + deploy to Cloudflare |
| `npm run db:migrate:local` / `db:migrate:remote` | Apply D1 migrations |
| `npm run cf:typegen` | Regenerate `cloudflare-env.d.ts` |
| `node scripts/gen-vapid.mjs` | Generate a VAPID key pair for Web Push |
| `npm run data:airports` / `data:worldmap` | Rebuild bundled airport / map data |

## Configuration

All settings are environment variables. Copy `.env.example` / `.dev.vars.example` for local use; in production put plain settings in `wrangler.jsonc` → `vars` and secrets in `wrangler secret put`.

| Variable | Secret? | Required | Purpose |
|---|---|---|---|
| `APP_ENV` | no | yes | `production` \| `development` \| `test`. Demo data is impossible in `production`. |
| `APP_URL` | no | yes | Public origin, e.g. `https://milesky.sa` (used for CSRF origin checks, emails, OAuth). |
| `DEMO_DATA` | no | no | `true` enables the labelled demo provider, development/test only. |
| `SESSION_SECRET` | **yes** | yes | ≥ 32 random chars; encrypts stored Seats.aero OAuth tokens (AES-GCM) and salts anonymous rate-limit keys. Sessions themselves are random tokens stored hashed in D1. |
| `ADMIN_EMAILS` | **yes** | yes | Comma-separated emails that get the admin role on registration. |
| `SEATS_AERO_API_KEY` | **yes** | for live data | Seats.aero Partner API key (server-side only). |
| `SEATS_AERO_BASE_URL` | no | no | Default `https://seats.aero/partnerapi`. |
| `SEATS_AERO_DAILY_BUDGET` | no | no | Max upstream calls/day (default 900). |
| `SEATS_AERO_OAUTH_CLIENT_ID` / `_SECRET` | **yes** | no | Only after Seats.aero approves OAuth for the app. |
| `SEATS_AERO_OAUTH_AUTHORIZE_URL` / `_TOKEN_URL` | no | no | OAuth endpoints given by Seats.aero on approval. |
| `RESEND_API_KEY` | **yes** | for email | Radar alerts and wallet reminders. |
| `EMAIL_FROM` | no | for email | Verified sender, e.g. `MileSky <alerts@milesky.sa>`. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | **yes** | for Web Push | From `node scripts/gen-vapid.mjs`. |
| `VAPID_SUBJECT` | no | for Web Push | `mailto:` contact. |
| `ANTHROPIC_API_KEY` | **yes** | for AI | Claude API key. Without it the assistant uses the rule-based parser. |
| `AI_MODEL` | no | for AI | Claude model id for the assistant (deliberately not hard-coded; set at deploy). |
| `NEXT_PUBLIC_CONTACT_EMAIL` | no | recommended | Privacy/contact address shown on legal pages. **Build-time** (inlined by Next.js). |

## Deploying to Cloudflare

**Quickest path (workers.dev, from GitHub):** add the repository secret `CLOUDFLARE_API_TOKEN` (an API Token from *My Profile → API Tokens → Create Token*, template "Edit Cloudflare Workers" plus **D1: Edit** and **Queues: Edit**; not the Global API Key). `.github/workflows/deploy-workers-dev.yml` then creates the D1 database, KV namespaces and queues (`scripts/cf-provision.mjs`), applies migrations, sets a random `SESSION_SECRET`, deploys to `https://milesky.<subdomain>.workers.dev` and checks `/api/v1/status`. Add the other secrets below with `wrangler secret put` when you have them.

Manual one-time setup (needs a Cloudflare account; `npx wrangler login` or `CLOUDFLARE_API_TOKEN`):

```bash
npx wrangler d1 create milesky-db                 # put the id in wrangler.jsonc → d1_databases
npx wrangler kv namespace create CACHE            # → kv_namespaces CACHE id
npx wrangler kv namespace create NEXT_INC_CACHE   # → kv_namespaces NEXT_INC_CACHE_KV id
npx wrangler queues create milesky-radar
npx wrangler queues create milesky-radar-dlq
# edit wrangler.jsonc → vars.APP_URL / EMAIL_FROM to your domain
for s in SESSION_SECRET ADMIN_EMAILS SEATS_AERO_API_KEY RESEND_API_KEY VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY VAPID_SUBJECT ANTHROPIC_API_KEY; do npx wrangler secret put $s; done
npm run db:migrate:remote
NEXT_PUBLIC_CONTACT_EMAIL=privacy@your-domain npm run cf:deploy
```

Then attach your custom domain in the Cloudflare dashboard (Workers → milesky → Domains & Routes). Secrets you skip simply switch the related feature to a clear "not configured" state (see `/ar/status`).

**CI/CD:** `.github/workflows/ci.yml` runs lint, typecheck, unit/integration tests, the Next.js and OpenNext builds and Playwright E2E on every push and PR. `.github/workflows/deploy.yml` deploys (migrations + Worker) when run manually, or on push to `main` once the repository variable `DEPLOY_ENABLED=true` is set; it needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Project layout

```
src/app/[locale]/…        pages (ar default, en); server components render headers for fast LCP
src/app/api/v1/…          REST API (route handlers wrapped by apiHandler: auth, CSRF, rate limit, flags)
src/components/…          client UI (search form, results, views, chrome)
src/lib/domain            unified flight schema, programs, constants
src/lib/engine            search orchestration, query parsing, calendar, explore
src/lib/providers         provider interface, Seats.aero, development-only demo provider
src/lib/infra             KV cache, retry, circuit breaker, structured logging
src/lib/security          API wrapper, rate limiting, CSRF/origin checks
src/lib/auth              PBKDF2 passwords, sessions
src/lib/radar, jobs       alert engine, cron + queue jobs
src/lib/ai                Claude tool-use assistant + rule-based intent parser
worker.ts                 Worker entry: OpenNext fetch + scheduled() + queue()
migrations/               D1 schema
tests/, e2e/              Vitest and Playwright suites
```

## Licence

Proprietary — © Random Selection (RS). All rights reserved. Third-party data and libraries keep their own licences (see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)).
