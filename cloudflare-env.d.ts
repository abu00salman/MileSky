// Bindings and variables available to the Worker. Keep in sync with wrangler.jsonc
// (regenerate a reference copy with `npm run cf:typegen`).
interface CloudflareEnv {
  DB: D1Database;
  CACHE: KVNamespace;
  RADAR_QUEUE: Queue<import("./src/lib/radar/types").RadarJob>;
  ASSETS?: Fetcher;

  APP_ENV: "production" | "staging" | "development" | "test";
  APP_URL: string;
  DEMO_DATA?: string;
  SEATS_AERO_BASE_URL?: string;
  SEATS_AERO_DAILY_BUDGET?: string;
  EMAIL_FROM?: string;
  AI_MODEL?: string;

  // Secrets
  SEATS_AERO_API_KEY?: string;
  SEATS_AERO_OAUTH_CLIENT_ID?: string;
  SEATS_AERO_OAUTH_CLIENT_SECRET?: string;
  SEATS_AERO_OAUTH_AUTHORIZE_URL?: string;
  SEATS_AERO_OAUTH_TOKEN_URL?: string;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  ANTHROPIC_API_KEY?: string;
  ADMIN_EMAILS?: string;
  TELEGRAM_BOT_TOKEN?: string;
}
