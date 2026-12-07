import { describe, expect, it } from "vitest";
import type { AwardOffer, SearchQuery, SearchResponse } from "@/lib/domain/schema";
import { forClient, trimOffers } from "@/lib/engine/trim";
import { buildCalendar, filterOffers, resolveDestination, runSearch, sortOffers, valueScore, type EngineDeps } from "@/lib/engine/search";
import { defaultSettings } from "@/lib/settings";
import { MemoryKV } from "@/lib/infra/kv";
import type { AwardProvider } from "@/lib/providers/types";
import { HttpError } from "@/lib/infra/resilience";

function offer(p: Partial<AwardOffer>): AwardOffer {
  return {
    id: p.id ?? Math.random().toString(36),
    program: "alfursan",
    airlines: ["SV"],
    origin: "JED",
    destination: "LHR",
    date: "2027-01-10",
    cabin: "business",
    milesCost: 70000,
    taxes: { amount: 100, currency: "USD" },
    seatsRemaining: 2,
    direct: true,
    stops: 0,
    durationMinutes: null,
    departsAt: null,
    arrivesAt: null,
    flightNumbers: null,
    segments: null,
    bookingUrl: null,
    source: { provider: "test", label: "Test", isDemo: false },
    lastUpdated: null,
    detailRef: null,
    ...p,
  };
}

const query: SearchQuery = {
  origins: ["JED"],
  destination: { kind: "airports", codes: ["LHR"] },
  tripType: "oneway",
  startDate: "2027-01-01",
  endDate: "2027-01-31",
  cabins: ["business"],
  passengers: 2,
  directOnly: false,
  maxMiles: null,
  maxTaxesSar: null,
  programs: [],
  sort: "miles",
};

function fakeProvider(impl: AwardProvider["search"], over: Partial<AwardProvider> = {}): AwardProvider {
  return {
    id: "test",
    label: "Test",
    isDemo: false,
    maxWindowDays: 365,
    supportedPrograms: () => ["alfursan", "skywards"],
    health: () => ({ configured: true, authMode: "api_key" }),
    estimateCalls: () => 1,
    search: impl,
    details: async () => null,
    ...over,
  };
}

function deps(provider: AwardProvider, over: Partial<EngineDeps> = {}): EngineDeps {
  const settings = defaultSettings();
  return {
    kv: new MemoryKV(),
    fetch: fetch,
    now: () => new Date("2026-12-07T00:00:00Z"),
    settings,
    providers: [{ provider, enabled: true, settings: settings.providers["seats.aero"]! }],
    quotaFor: () => 10,
    anonymous: false,
    retry: { retries: 1, baseDelayMs: 1, maxDelayMs: 1, sleep: async () => {} },
    ...over,
  };
}

describe("filters", () => {
  it("excludes only offers known to violate constraints", () => {
    const list = [
      offer({ id: "a", seatsRemaining: 1 }), // fewer seats than passengers → out
      offer({ id: "b", seatsRemaining: null }), // unknown → kept
      offer({ id: "c", milesCost: 120000 }), // over max miles → out
      offer({ id: "d", direct: false }),
      offer({ id: "e", taxes: { amount: 1000, currency: "USD" } }), // 3750 SAR > 2000 → out
      offer({ id: "f", taxes: { amount: 99999, currency: "EUR" } }), // not convertible → kept
    ];
    const out = filterOffers(list, { ...query, maxMiles: 100000, maxTaxesSar: 2000, directOnly: true }, null);
    expect(out.map((o) => o.id)).toEqual(["b", "f"]);
  });
});

describe("sorting", () => {
  it("sorts by miles with unknown last, and by value using the valuation assumption", () => {
    const s = defaultSettings();
    const list = [offer({ id: "x", milesCost: null }), offer({ id: "y", milesCost: 90000 }), offer({ id: "z", milesCost: 60000, taxes: { amount: 2000, currency: "USD" } })];
    expect(sortOffers(list, "miles", s).map((o) => o.id)).toEqual(["z", "y", "x"]);
    // value: z = 60000*0.04 + 7500 = 9900 ; y = 3600 + 375 = 3975
    expect(sortOffers(list, "value", s).map((o) => o.id)).toEqual(["y", "z", "x"]);
    expect(valueScore(list[0]!, s)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("resolveDestination", () => {
  it("expands a country to its airports", () => {
    const r = resolveDestination({ ...query, destination: { kind: "country", country: "GB" } });
    expect(r.destinations).toContain("LHR");
    expect(r.country).toBe("GB");
  });
  it("keeps regions as region searches", () => {
    expect(resolveDestination({ ...query, destination: { kind: "region", region: "Europe" } })).toEqual({ destinations: null, region: "Europe", country: null });
  });
});

describe("runSearch", () => {
  it("returns provider results, caches them, and reports live data", async () => {
    let calls = 0;
    const p = fakeProvider(async () => {
      calls++;
      return [offer({ id: "1" }), offer({ id: "2", milesCost: 50000 })];
    });
    const d = deps(p);
    const r1 = await runSearch(query, d);
    expect(r1.outbound.map((o) => o.id)).toEqual(["2", "1"]);
    expect(r1.hasLiveData).toBe(true);
    expect(r1.providers[0]).toMatchObject({ state: "ok", cached: false, resultCount: 2 });
    const r2 = await runSearch(query, d);
    expect(r2.providers[0]).toMatchObject({ state: "ok", cached: true });
    expect(calls).toBe(1);
  });

  it("reports not_configured instead of inventing data", async () => {
    const p = fakeProvider(async () => [offer({})], { health: () => ({ configured: false, reason: "missing key" }) });
    const r = await runSearch(query, deps(p));
    expect(r.outbound).toEqual([]);
    expect(r.hasLiveData).toBe(false);
    expect(r.providers[0]).toMatchObject({ state: "not_configured", message: "missing key" });
  });

  it("enforces the daily quota", async () => {
    const p = fakeProvider(async () => [], { estimateCalls: () => 6 });
    const d = deps(p, { quotaFor: () => 10 });
    expect((await runSearch(query, d)).providers[0]!.state).toBe("ok");
    expect((await runSearch({ ...query, endDate: "2027-01-30" }, d)).providers[0]!.state).toBe("quota_exhausted");
  });

  it("sanitizes upstream errors and opens the circuit after repeated failures", async () => {
    const p = fakeProvider(async () => {
      throw new HttpError(503, "secret-bearing upstream message");
    });
    const d = deps(p, { quotaFor: () => 1000 });
    for (let i = 0; i < 5; i++) {
      const r = await runSearch({ ...query, endDate: `2027-01-${10 + i}` }, d);
      expect(r.providers[0]).toMatchObject({ state: "error", message: "upstream_unavailable" });
    }
    const r = await runSearch({ ...query, endDate: "2027-01-20" }, d);
    expect(r.providers[0]!.state).toBe("circuit_open");
  });

  it("blocks anonymous searches when the provider requires sign-in", async () => {
    const p = fakeProvider(async () => [offer({})]);
    const d = deps(p, { anonymous: true });
    d.providers[0]!.settings = { ...d.providers[0]!.settings, allowAnonymous: false };
    const r = await runSearch(query, d);
    expect(r.providers[0]).toMatchObject({ state: "unsupported_query", message: "sign_in_required" });
  });

  it("rejects windows longer than the source allows", async () => {
    const p = fakeProvider(async () => [], { maxWindowDays: 30 });
    const r = await runSearch(query, deps(p));
    expect(r.providers[0]).toMatchObject({ state: "unsupported_query", message: "window_too_long" });
  });

  it("searches the return leg for round trips", async () => {
    const p = fakeProvider(async (params) =>
      params.origins[0] === "LHR" ? [offer({ id: "back", origin: "LHR", destination: "JED", date: "2027-02-05" })] : [offer({ id: "out" })],
    );
    const r = await runSearch({ ...query, tripType: "roundtrip", returnStartDate: "2027-02-01", returnEndDate: "2027-02-10" }, deps(p));
    expect(r.outbound.map((o) => o.id)).toEqual(["out"]);
    expect(r.inbound.map((o) => o.id)).toEqual(["back"]);
  });
});

describe("buildCalendar", () => {
  it("distinguishes available, limited, none and unknown", () => {
    const offers = [offer({ date: "2027-01-01", seatsRemaining: 6, milesCost: 80000 }), offer({ date: "2027-01-01", seatsRemaining: 2, milesCost: 70000 }), offer({ date: "2027-01-02", seatsRemaining: 1 })];
    const days = buildCalendar(offers, "2027-01-01", "2027-01-03", true, 1);
    expect(days.map((d) => d.status)).toEqual(["available", "limited", "none"]);
    expect(days[0]).toMatchObject({ minMiles: 70000, seats: 6 });
    expect(buildCalendar([], "2027-01-01", "2027-01-01", false)[0]!.status).toBe("unknown");
  });
});


describe("result trimming for the browser", () => {
  const mk = (i: number, date: string, program: string, miles: number | null): AwardOffer =>
    ({ id: `o${i}`, program, airlines: [], origin: "RUH", destination: "LHR", date, cabin: "business", milesCost: miles, taxes: null, seatsRemaining: null, direct: null, stops: null, durationMinutes: null, departsAt: null, arrivesAt: null, flightNumbers: null, segments: null, bookingUrl: null, source: { provider: "x", label: "x", isDemo: false }, lastUpdated: null, detailRef: null }) as AwardOffer;

  it("keeps the top N plus the best offer of every day and program", () => {
    const sorted = [mk(1, "2027-01-01", "alfursan", 50_000), mk(2, "2027-01-01", "alfursan", 60_000), mk(3, "2027-01-02", "skywards", 90_000), mk(4, "2027-01-03", "alfursan", 99_000)];
    expect(trimOffers(sorted, 1).map((o) => o.id)).toEqual(["o1", "o3", "o4"]);
    expect(trimOffers(sorted, 10)).toBe(sorted);
  });

  it("computes the calendar over the full set and reports totals", () => {
    const outbound = Array.from({ length: 5 }, (_, i) => mk(i, `2027-01-0${i + 1}`, "alfursan", 50_000 + i));
    const res = { query: { startDate: "2027-01-01", endDate: "2027-01-05", passengers: 1 }, outbound, inbound: [], providers: [{ state: "ok" }], hasLiveData: true, generatedAt: "" } as unknown as SearchResponse;
    const c = forClient(res, 2);
    expect(c.totals).toEqual({ outbound: 5, inbound: 0 });
    expect(c.calendar!.filter((d) => d.status !== "none")).toHaveLength(5);
  });
});
