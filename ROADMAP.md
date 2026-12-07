# MileSky roadmap

## v1.0 (this release)
Search (multi-airport, region/country/anywhere, flexible windows up to 365 days, four cabins, filters, program comparison, sorting, share, saved searches) · seat calendar · Explore with 8 presets and map · Radar (email + Web Push, de-duplicated, cron + queue) · manual Wallet with expiry reminders and verified transfer rules · Calculator with visible assumptions · bilingual AI assistant grounded in search results · admin dashboard with kill switch, flags, quotas, overrides and audit log · status page · PWA · Arabic-first RTL + English · light/dark · PDPL controls (export, deletion, retention jobs) · password reset.

## Before public launch (needs the owner)
1. **Seats.aero commercial terms**: confirm the plan allows display in a public product; obtain the production API key; re-verify the fields in `docs/DATA_SOURCES.md` against a live response.
2. **Cloudflare resources and domain**: create D1/KV/Queues, set secrets, deploy, attach the domain, enable the deploy workflow.
3. **Email**: verify the sending domain in Resend (SPF/DKIM/DMARC).
4. **Legal review** of the Arabic and English privacy policy and terms against PDPL by a Saudi-qualified lawyer; set `NEXT_PUBLIC_CONTACT_EMAIL`.
5. **Transfer rules**: enter verified bank → airline transfer ratios (Al Rajhi Mokafaa, SNB AlAhli, SAB, Alinma, …) with sources in the admin dashboard.
6. Lighthouse and accessibility re-check on the production domain.

## v1.1 (next)
- Seats.aero OAuth once the app is approved (code path exists behind the `seatsAeroOAuth` flag).
- Telegram Radar channel (notifier interface exists; needs a bot, a linking flow and a `telegram_links` table).
- Email address verification at sign-up.
- Radar: "price drop below X" thresholds per watch and a weekly digest.
- Calendar: multi-month heatmap view and round-trip pairing.
- Explore: map zoom/pan and filtering by month.
- Admin: CSV export of usage; per-provider latency charts.
- Performance: render more of the flight details, calculator and results views as server components to cut hydration time (Lighthouse mobile 90–94 on those three pages, ≥ 95 elsewhere).

## v1.2+
- Additional licensed data sources through the provider interface (e.g. direct partnerships with programs).
- Saudi/GCC credit-card earning catalogue (verified, sourced).
- Native wrappers (TWA for Android, App Store listing) on top of the PWA.
- Family/companion seat planner and multi-city award search.
- Public API keys with per-key quotas for partners.
