/** Wires the search engine to the request context (providers, quotas, usage logging). */
import type { AppContext } from "@/lib/context";
import type { AwardOffer, SearchQuery, SearchResponse } from "@/lib/domain/schema";
import type { RuntimeSettings } from "@/lib/settings";
import type { SessionUser } from "@/lib/auth/session";
import { buildProviders } from "@/lib/providers/registry";
import { getUserSeatsAeroAuth } from "@/lib/providers/seatsaero/oauth";
import { runSearch, type EngineDeps } from "@/lib/engine/search";
import { destinationToParam } from "@/lib/engine/query";
import { DemoProvider } from "@/lib/providers/demo/provider";
import type { OfferDetails } from "@/lib/providers/types";
import { newId, nowIso, run } from "@/lib/db/util";
import { log } from "@/lib/infra/log";

export async function providersFor(app: AppContext, settings: RuntimeSettings, user: SessionUser | null) {
  let userAuth = null;
  if (user && app.db && settings.features.seatsAeroOAuth) {
    userAuth = await getUserSeatsAeroAuth(app.config, app.db, app.fetch, user.id).catch(() => null);
  }
  return buildProviders(app.config, settings, userAuth);
}

export function recordUsage(app: AppContext) {
  return (provider: string, calls: number, errors: number) => {
    if (!app.db || (calls === 0 && errors === 0)) return;
    const day = app.now().toISOString().slice(0, 10);
    app.waitUntil(
      run(
        app.db,
        "INSERT INTO api_usage (day, provider, calls, errors) VALUES (?, ?, ?, ?) ON CONFLICT(day, provider) DO UPDATE SET calls = calls + excluded.calls, errors = errors + excluded.errors",
        day,
        provider,
        calls,
        errors,
      ).catch((err) => log.warn("usage_record_failed", { err })),
    );
  };
}

export async function engineDeps(app: AppContext, settings: RuntimeSettings, user: SessionUser | null, anonymous = !user): Promise<EngineDeps> {
  return {
    kv: app.kv,
    fetch: app.fetch,
    now: app.now,
    settings,
    providers: await providersFor(app, settings, user),
    quotaFor: (id) => (id === "seats.aero" ? app.config.seatsAero.dailyBudget : 1_000_000),
    anonymous,
    recordUsage: recordUsage(app),
  };
}

export async function performSearch(
  app: AppContext,
  settings: RuntimeSettings,
  query: SearchQuery,
  user: SessionUser | null,
  opts: { anonymous?: boolean; log?: boolean } = {},
): Promise<SearchResponse> {
  const started = Date.now();
  const deps = await engineDeps(app, settings, user, opts.anonymous ?? !user);
  const res = await runSearch(query, deps);
  if (app.db && opts.log !== false) {
    const errors = res.providers.filter((p) => p.state === "error").map((p) => `${p.provider}:${p.message}`);
    app.waitUntil(
      run(
        app.db,
        "INSERT INTO search_log (id, created_at, user_id, origins, destination, cabins, result_count, duration_ms, error, providers_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        newId("srch"),
        nowIso(app.now()),
        user?.id ?? null,
        query.origins.join(","),
        destinationToParam(query.destination),
        query.cabins.join(","),
        res.outbound.length + res.inbound.length,
        Date.now() - started,
        errors.length ? errors.join("; ").slice(0, 500) : null,
        JSON.stringify(res.providers.map((p) => ({ p: p.provider, s: p.state, n: p.resultCount, c: p.cached }))),
      ).catch((err) => log.warn("search_log_failed", { err })),
    );
  }
  return res;
}

export async function offerDetails(
  app: AppContext,
  settings: RuntimeSettings,
  offerId: string,
  user: SessionUser | null,
): Promise<{ details: OfferDetails | null; offer: AwardOffer | null; state: "ok" | "not_found" | "not_configured" | "error" }> {
  const providerId = offerId.split(":")[0];
  const providers = await providersFor(app, settings, user);
  const reg = providers.find((p) => p.provider.id === providerId);
  if (!reg || !reg.enabled) return { details: null, offer: null, state: "not_found" };
  if (!reg.provider.health().configured) return { details: null, offer: null, state: "not_configured" };
  try {
    const details = await reg.provider.details(offerId, { kv: app.kv, fetch: app.fetch, now: app.now });
    const offer = reg.provider instanceof DemoProvider ? reg.provider.offer(offerId) : null;
    return { details, offer, state: details ? "ok" : "not_found" };
  } catch (err) {
    log.warn("offer_details_failed", { provider: providerId, err });
    return { details: null, offer: null, state: "error" };
  }
}
