/**
 * MileSky Search engine: fans a query out to every enabled provider with caching, request
 * de-duplication, quotas, retries and circuit breaking, then filters and sorts the unified offers.
 */
import type { AwardOffer, ProviderOutcome, Region, SearchQuery, SearchResponse, SortKey } from "@/lib/domain/schema";
import { airportsInCountry, getAirport } from "@/lib/geo/airports";
import { toSar } from "@/lib/calculator/currency";
import { getJSON, putJSON, type KVStore } from "@/lib/infra/kv";
import { CircuitBreaker, DailyQuota, HttpError, InflightDeduper, withRetry } from "@/lib/infra/resilience";
import { log } from "@/lib/infra/log";
import type { RuntimeSettings } from "@/lib/settings";
import type { RegisteredProvider } from "@/lib/providers/registry";
import type { ProviderSearchParams } from "@/lib/providers/types";
import { ProviderNotConfiguredError } from "@/lib/providers/types";

export interface EngineDeps {
  kv: KVStore;
  fetch: typeof fetch;
  now: () => Date;
  settings: RuntimeSettings;
  providers: RegisteredProvider[];
  /** Daily call budget per provider id. */
  quotaFor: (providerId: string) => number;
  anonymous: boolean;
  /** Records upstream usage (calls/errors) for the admin dashboard. */
  recordUsage?: (providerId: string, calls: number, errors: number) => void;
  retry?: { retries: number; baseDelayMs: number; maxDelayMs: number; sleep?: (ms: number) => Promise<void> };
}

const deduper = new InflightDeduper();

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1;
}

export interface ResolvedDestination {
  destinations: string[] | null;
  region: Region | null;
  country: string | null;
}

export function resolveDestination(q: SearchQuery): ResolvedDestination {
  const d = q.destination;
  switch (d.kind) {
    case "airports":
      return { destinations: d.codes, region: null, country: null };
    case "country": {
      const codes = airportsInCountry(d.country)
        .sort((a, b) => Number(b.large) - Number(a.large))
        .slice(0, 20)
        .map((a) => a.code);
      return { destinations: codes, region: null, country: d.country };
    }
    case "region":
      return { destinations: null, region: d.region, country: null };
    case "anywhere":
      return { destinations: null, region: null, country: null };
  }
}

async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function sanitizeError(err: unknown): string {
  if (err instanceof ProviderNotConfiguredError) return "not_configured";
  if (err instanceof HttpError) {
    if (err.status === 401 || err.status === 403) return "upstream_auth_failed";
    if (err.status === 429) return "upstream_rate_limited";
    if (err.status >= 500) return "upstream_unavailable";
    return `upstream_http_${err.status}`;
  }
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) return "upstream_timeout";
  if (err instanceof Error && err.message.includes("unexpected response shape")) return "upstream_schema_changed";
  return "upstream_error";
}

/** Runs one direction (outbound or inbound) against all providers. */
export async function searchProviders(
  params: ProviderSearchParams,
  deps: EngineDeps,
): Promise<{ offers: AwardOffer[]; outcomes: ProviderOutcome[] }> {
  const offers: AwardOffer[] = [];
  const outcomes: ProviderOutcome[] = [];
  const windowDays = daysBetween(params.startDate, params.endDate);

  await Promise.all(
    deps.providers.map(async ({ provider, enabled, settings }) => {
      const base = { provider: provider.id, label: provider.label, isDemo: provider.isDemo, resultCount: 0, cached: false };
      const programs = params.programs.filter(
        (p) => provider.supportedPrograms().includes(p) && deps.settings.programs[p]?.enabled !== false,
      );
      if (!enabled) return outcomes.push({ ...base, state: "disabled" });
      if (deps.anonymous && (!settings.allowAnonymous || !deps.settings.features.anonymousSearch))
        return outcomes.push({ ...base, state: "unsupported_query", message: "sign_in_required" });
      const health = provider.health();
      if (!health.configured) return outcomes.push({ ...base, state: "not_configured", message: health.reason });
      if (!programs.length) return outcomes.push({ ...base, state: "unsupported_query", message: "no_supported_programs" });
      if (windowDays > Math.min(provider.maxWindowDays, settings.maxWindowDays))
        return outcomes.push({ ...base, state: "unsupported_query", message: "window_too_long" });
      if (!params.destinations && !settings.allowRegionSearch)
        return outcomes.push({ ...base, state: "unsupported_query", message: "region_search_disabled" });

      const p = { ...params, programs };
      const cacheKey = `search:v1:${provider.id}:${health.authMode}:${await sha256Hex(JSON.stringify(p))}`;
      const cached = await getJSON<AwardOffer[]>(deps.kv, cacheKey);
      if (cached) {
        offers.push(...cached);
        return outcomes.push({ ...base, state: "ok", resultCount: cached.length, cached: true });
      }

      const breaker = new CircuitBreaker(deps.kv, provider.id, { failureThreshold: 5, cooldownMs: 120_000, now: () => deps.now().getTime() });
      if (!(await breaker.canRequest())) return outcomes.push({ ...base, state: "circuit_open" });

      const calls = provider.estimateCalls(p);
      if (calls > 0) {
        const quota = new DailyQuota(deps.kv, provider.id, deps.quotaFor(provider.id), deps.now);
        if (!(await quota.tryConsume(calls))) return outcomes.push({ ...base, state: "quota_exhausted" });
      }

      try {
        const result = await deduper.run(cacheKey, () =>
          withRetry(() => provider.search(p, { kv: deps.kv, fetch: deps.fetch, now: deps.now }), deps.retry ?? { retries: 2, baseDelayMs: 300, maxDelayMs: 3000 }),
        );
        await breaker.recordSuccess();
        await putJSON(deps.kv, cacheKey, result, deps.settings.cache.searchTtlSeconds);
        deps.recordUsage?.(provider.id, calls, 0);
        offers.push(...result);
        outcomes.push({ ...base, state: "ok", resultCount: result.length });
      } catch (err) {
        const message = sanitizeError(err);
        // Only upstream health problems count towards the breaker, not bad requests.
        if (!(err instanceof HttpError) || err.status >= 500 || err.status === 429) await breaker.recordFailure();
        deps.recordUsage?.(provider.id, calls, 1);
        log.warn("provider_search_failed", { provider: provider.id, message });
        outcomes.push({ ...base, state: "error", message });
      }
    }),
  );
  return { offers, outcomes };
}

export function taxesInSar(o: AwardOffer): number | null {
  return o.taxes ? toSar(o.taxes.amount, o.taxes.currency) : null;
}

/**
 * Value score in SAR-equivalent (lower is better): miles × assumed SAR/mile + taxes in SAR
 * + a small time penalty. Uses the admin-editable valuation ASSUMPTION; unknown miles sort last.
 */
export function valueScore(o: AwardOffer, settings: RuntimeSettings): number {
  if (o.milesCost === null) return Number.POSITIVE_INFINITY;
  const perMile = settings.valuation.perProgram[o.program] ?? settings.valuation.defaultSarPerMile;
  const tax = taxesInSar(o) ?? 0;
  const timePenalty = o.durationMinutes !== null ? o.durationMinutes * 0.5 : o.direct ? 0 : 120;
  return o.milesCost * perMile + tax + timePenalty;
}

const nullLast = (a: number | null, b: number | null) => (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY);

export function sortOffers(offers: AwardOffer[], sort: SortKey, settings: RuntimeSettings): AwardOffer[] {
  const copy = [...offers];
  const byDate = (a: AwardOffer, b: AwardOffer) => a.date.localeCompare(b.date);
  switch (sort) {
    case "miles":
      return copy.sort((a, b) => nullLast(a.milesCost, b.milesCost) || byDate(a, b));
    case "duration":
      return copy.sort(
        (a, b) =>
          nullLast(a.durationMinutes, b.durationMinutes) ||
          Number(b.direct === true) - Number(a.direct === true) ||
          nullLast(a.milesCost, b.milesCost),
      );
    case "value":
      return copy.sort((a, b) => valueScore(a, settings) - valueScore(b, settings) || byDate(a, b));
    case "date":
      return copy.sort((a, b) => byDate(a, b) || nullLast(a.milesCost, b.milesCost));
  }
}

/**
 * Filters exclude only offers KNOWN to violate a constraint. Offers with unknown values
 * (e.g. seats not reported) are kept and shown as "Unknown" in the UI.
 */
export function filterOffers(offers: AwardOffer[], q: SearchQuery, country: string | null): AwardOffer[] {
  return offers.filter((o) => {
    if (q.directOnly && o.direct === false) return false;
    if (o.seatsRemaining !== null && o.seatsRemaining < q.passengers) return false;
    if (q.maxMiles !== null && o.milesCost !== null && o.milesCost > q.maxMiles) return false;
    if (q.maxTaxesSar !== null) {
      const t = taxesInSar(o);
      if (t !== null && t > q.maxTaxesSar) return false;
    }
    if (country && getAirport(o.destination)?.country !== country) return false;
    return true;
  });
}

function mergeOutcomes(a: ProviderOutcome[], b: ProviderOutcome[]): ProviderOutcome[] {
  if (!b.length) return a;
  return a.map((o) => {
    const other = b.find((x) => x.provider === o.provider);
    if (!other) return o;
    const state = o.state === "ok" ? other.state : o.state;
    return { ...o, state, message: o.message ?? other.message, resultCount: o.resultCount + other.resultCount, cached: o.cached && other.cached };
  });
}

export async function runSearch(q: SearchQuery, deps: EngineDeps): Promise<SearchResponse> {
  const dest = resolveDestination(q);
  const programs = q.programs.length ? q.programs : Object.keys(deps.settings.programs);
  const out = await searchProviders(
    {
      origins: q.origins,
      destinations: dest.destinations,
      destinationRegion: dest.region,
      startDate: q.startDate,
      endDate: q.endDate,
      cabins: q.cabins,
      programs,
      directOnly: q.directOnly,
    },
    deps,
  );
  const outbound = sortOffers(filterOffers(out.offers, q, dest.country), q.sort, deps.settings);

  let inbound: AwardOffer[] = [];
  let outcomes = out.outcomes;
  if (q.tripType === "roundtrip" && q.returnStartDate && q.returnEndDate) {
    const returnOrigins = dest.destinations ?? [...new Set(outbound.map((o) => o.destination))].slice(0, 10);
    if (returnOrigins.length) {
      const back = await searchProviders(
        {
          origins: returnOrigins,
          destinations: q.origins,
          destinationRegion: null,
          startDate: q.returnStartDate,
          endDate: q.returnEndDate,
          cabins: q.cabins,
          programs,
          directOnly: q.directOnly,
        },
        deps,
      );
      inbound = sortOffers(filterOffers(back.offers, { ...q }, null), q.sort, deps.settings);
      outcomes = mergeOutcomes(outcomes, back.outcomes);
    }
  }

  return {
    query: q,
    outbound,
    inbound,
    providers: outcomes,
    hasLiveData: outcomes.some((o) => o.state === "ok" && !o.isDemo),
    generatedAt: deps.now().toISOString(),
  };
}

export { buildCalendar, type CalendarDay } from "./calendar";
