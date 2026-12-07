import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { buildProviders } from "@/lib/providers/registry";
import { CircuitBreaker, DailyQuota } from "@/lib/infra/resilience";
import { first } from "@/lib/db/util";

/** Public system status. Exposes health states only — never keys, error bodies or user data. */
export const GET = apiHandler({ rate: RULES.read }, async ({ app, settings }) => {
  let database: "operational" | "down" | "not_configured" = "not_configured";
  if (app.db) {
    try {
      await first(app.db, "SELECT 1 AS ok");
      database = "operational";
    } catch {
      database = "down";
    }
  }
  let cache: "operational" | "down" = "operational";
  try {
    await app.kv.put("status:ping", String(Date.now()), { expirationTtl: 60 });
  } catch {
    cache = "down";
  }
  const providers = await Promise.all(
    buildProviders(app.config, settings).map(async ({ provider, enabled }) => {
      const breaker = await new CircuitBreaker(app.kv, provider.id).state();
      const quota = new DailyQuota(app.kv, provider.id, provider.id === "seats.aero" ? app.config.seatsAero.dailyBudget : 0);
      const configured = provider.health().configured;
      return {
        id: provider.id,
        label: provider.label,
        isDemo: provider.isDemo,
        state: !enabled ? "disabled" : !configured ? "not_configured" : breaker === "open" ? "degraded" : "operational",
        quota: provider.isDemo ? null : { used: await quota.used(), limit: quota.dailyLimit },
      };
    }),
  );
  return json({
    checkedAt: app.now().toISOString(),
    env: app.config.env,
    services: {
      database,
      cache,
      queue: app.radarQueue ? "operational" : "not_configured",
      email: app.config.email.resendApiKey ? "operational" : "not_configured",
      push: app.config.push ? "operational" : "not_configured",
      ai: app.config.ai.anthropicApiKey ? "operational" : "not_configured",
    },
    providers,
    banner: settings.features.maintenanceBanner || null,
  });
});
