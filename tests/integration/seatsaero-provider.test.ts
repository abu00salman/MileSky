import { describe, expect, it, vi } from "vitest";
import { SeatsAeroProvider } from "@/lib/providers/seatsaero/provider";
import { runSearch } from "@/lib/engine/search";
import { defaultSettings } from "@/lib/settings";
import { MemoryKV } from "@/lib/infra/kv";
import { searchPage1, tripsResponse } from "../fixtures/seatsaero";

function mockFetch(handler: (url: URL, init?: RequestInit) => Response) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => handler(new URL(String(input)), init));
}

describe("SeatsAeroProvider (mocked upstream)", () => {
  const settings = defaultSettings();

  it("sends the API key server-side and maps cached search results through the engine", async () => {
    const f = mockFetch((url, init) => {
      expect(url.pathname).toBe("/partnerapi/search");
      expect(url.searchParams.get("origin_airport")).toBe("JED");
      expect(url.searchParams.get("destination_airport")).toBe("LHR");
      expect(url.searchParams.get("sources")).toBe("saudia,qatar");
      expect(new Headers(init?.headers).get("Partner-Authorization")).toBe("pro_test_key");
      return Response.json(searchPage1);
    });
    const provider = new SeatsAeroProvider({ baseUrl: "https://seats.aero/partnerapi", auth: { kind: "api_key", key: "pro_test_key" } });
    const r = await runSearch(
      { origins: ["JED"], destination: { kind: "airports", codes: ["LHR"] }, tripType: "oneway", startDate: "2027-01-01", endDate: "2027-01-31", cabins: ["business"], passengers: 1, directOnly: false, maxMiles: null, maxTaxesSar: null, programs: ["alfursan", "privilege-club"], sort: "miles" },
      { kv: new MemoryKV(), fetch: f as unknown as typeof fetch, now: () => new Date(), settings, providers: [{ provider, enabled: true, settings: settings.providers["seats.aero"]! }], quotaFor: () => 100, anonymous: false },
    );
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.outbound.map((o) => [o.program, o.milesCost])).toEqual([
      ["alfursan", 70000],
      ["privilege-club", 85000],
    ]);
    expect(r.hasLiveData).toBe(true);
    expect(JSON.stringify(r)).not.toContain("pro_test_key");
  });

  it("uses bulk availability per program for region searches and filters by origin", async () => {
    const seen: string[] = [];
    const f = mockFetch((url) => {
      expect(url.pathname).toBe("/partnerapi/availability");
      seen.push(`${url.searchParams.get("source")}:${url.searchParams.get("origin_region")}:${url.searchParams.get("destination_region")}`);
      return Response.json(searchPage1);
    });
    const provider = new SeatsAeroProvider({ baseUrl: "https://seats.aero/partnerapi", auth: { kind: "oauth", accessToken: "tok" } });
    const offers = await provider.search(
      { origins: ["RUH"], destinations: null, destinationRegion: "Europe", startDate: "2027-01-01", endDate: "2027-01-31", cabins: ["business"], programs: ["alfursan", "skywards"], directOnly: false },
      { kv: new MemoryKV(), fetch: f as unknown as typeof fetch, now: () => new Date() },
    );
    expect(seen).toEqual(["saudia:Middle East:Europe", "emirates:Middle East:Europe"]);
    expect(offers).toEqual([]); // fixture rows depart JED, not RUH
  });

  it("fetches and caches trip details", async () => {
    const f = mockFetch((url, init) => {
      expect(url.pathname).toBe("/partnerapi/trips/avail1");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok");
      return Response.json(tripsResponse);
    });
    const kv = new MemoryKV();
    const provider = new SeatsAeroProvider({ baseUrl: "https://seats.aero/partnerapi", auth: { kind: "oauth", accessToken: "tok" } });
    const d1 = await provider.details("seats.aero:avail1:business", { kv, fetch: f as unknown as typeof fetch, now: () => new Date() });
    const d2 = await provider.details("seats.aero:avail1:business", { kv, fetch: f as unknown as typeof fetch, now: () => new Date() });
    expect(d1!.itineraries[0]!.segments).toHaveLength(2);
    expect(d2).toEqual(d1);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("surfaces auth failures as sanitized provider errors", async () => {
    const f = mockFetch(() => new Response("invalid key pro_test_key", { status: 401 }));
    const provider = new SeatsAeroProvider({ baseUrl: "https://seats.aero/partnerapi", auth: { kind: "api_key", key: "pro_test_key" } });
    const r = await runSearch(
      { origins: ["JED"], destination: { kind: "airports", codes: ["LHR"] }, tripType: "oneway", startDate: "2027-01-01", endDate: "2027-01-31", cabins: ["business"], passengers: 1, directOnly: false, maxMiles: null, maxTaxesSar: null, programs: [], sort: "miles" },
      { kv: new MemoryKV(), fetch: f as unknown as typeof fetch, now: () => new Date(), settings, providers: [{ provider, enabled: true, settings: settings.providers["seats.aero"]! }], quotaFor: () => 100, anonymous: false },
    );
    expect(r.providers[0]).toMatchObject({ state: "error", message: "upstream_auth_failed" });
    expect(JSON.stringify(r)).not.toContain("pro_test_key");
  });

  it("reports not configured without an API key", () => {
    expect(new SeatsAeroProvider({ baseUrl: "x", auth: null }).health().configured).toBe(false);
  });
});
