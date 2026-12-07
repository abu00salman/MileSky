/** Typed, validated view of the Worker environment. Secrets stay on the server. */
export interface AppConfig {
  env: "production" | "staging" | "development" | "test";
  appUrl: string;
  /** Demo data can only ever be enabled outside production/staging. */
  demoEnabled: boolean;
  seatsAero: {
    baseUrl: string;
    apiKey: string | null;
    dailyBudget: number;
    oauth: { clientId: string; clientSecret: string; authorizeUrl: string; tokenUrl: string } | null;
  };
  sessionSecret: string | null;
  adminEmails: string[];
  email: { resendApiKey: string | null; from: string };
  push: { publicKey: string; privateKey: string; subject: string } | null;
  ai: { anthropicApiKey: string | null; model: string | null };
  telegramBotToken: string | null;
}

type EnvLike = Partial<Record<keyof CloudflareEnv, unknown>>;

function s(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

export function loadConfig(env: EnvLike): AppConfig {
  const appEnv = (s(env.APP_ENV) ?? "production") as AppConfig["env"];
  const nonProd = appEnv === "development" || appEnv === "test";
  const oauthId = s(env.SEATS_AERO_OAUTH_CLIENT_ID);
  const oauthSecret = s(env.SEATS_AERO_OAUTH_CLIENT_SECRET);
  const oauthAuthorize = s(env.SEATS_AERO_OAUTH_AUTHORIZE_URL);
  const oauthToken = s(env.SEATS_AERO_OAUTH_TOKEN_URL);
  const vapidPub = s(env.VAPID_PUBLIC_KEY);
  const vapidPriv = s(env.VAPID_PRIVATE_KEY);
  return {
    env: appEnv,
    appUrl: s(env.APP_URL) ?? "http://localhost:3000",
    demoEnabled: nonProd && s(env.DEMO_DATA) === "true",
    seatsAero: {
      baseUrl: s(env.SEATS_AERO_BASE_URL) ?? "https://seats.aero/partnerapi",
      apiKey: s(env.SEATS_AERO_API_KEY),
      dailyBudget: Math.max(0, Number(s(env.SEATS_AERO_DAILY_BUDGET) ?? 900) || 900),
      oauth:
        oauthId && oauthSecret && oauthAuthorize && oauthToken
          ? { clientId: oauthId, clientSecret: oauthSecret, authorizeUrl: oauthAuthorize, tokenUrl: oauthToken }
          : null,
    },
    sessionSecret: s(env.SESSION_SECRET),
    adminEmails: (s(env.ADMIN_EMAILS) ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    email: { resendApiKey: s(env.RESEND_API_KEY), from: s(env.EMAIL_FROM) ?? "MileSky <alerts@localhost>" },
    push: vapidPub && vapidPriv ? { publicKey: vapidPub, privateKey: vapidPriv, subject: s(env.VAPID_SUBJECT) ?? "mailto:admin@localhost" } : null,
    ai: { anthropicApiKey: s(env.ANTHROPIC_API_KEY), model: s(env.AI_MODEL) ?? null },
    telegramBotToken: s(env.TELEGRAM_BOT_TOKEN),
  };
}
