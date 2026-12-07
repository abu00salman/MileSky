import { describe, expect, it } from "vitest";
import { parseSearchParams, queryToSearchParams } from "@/lib/engine/query";

describe("search params", () => {
  it("parses a full share link and round-trips it", () => {
    const r = parseSearchParams(new URLSearchParams("from=jed,ruh&to=LHR&start=2027-01-01&end=2027-01-31&trip=roundtrip&rstart=2027-02-01&rend=2027-02-10&cabins=business,first&pax=2&direct=1&maxMiles=90000&maxTaxes=500&programs=alfursan&sort=value"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.query).toMatchObject({ origins: ["JED", "RUH"], destination: { kind: "airports", codes: ["LHR"] }, passengers: 2, directOnly: true, maxMiles: 90000, maxTaxesSar: 500, programs: ["alfursan"], sort: "value", cabins: ["business", "first"] });
    const again = parseSearchParams(queryToSearchParams(r.query));
    expect(again.ok && again.query).toEqual(r.query);
  });

  it("supports country, region and anywhere destinations", () => {
    for (const [to, kind] of [["country:gb", "country"], ["region:europe", "region"], ["anywhere", "anywhere"]] as const) {
      const r = parseSearchParams({ from: "RUH", to, start: "2027-01-01", end: "2027-01-07" });
      expect(r.ok && r.query.destination.kind).toBe(kind);
    }
  });

  it("rejects invalid input", () => {
    const bad = [
      { from: "XXX", to: "LHR", start: "2027-01-01", end: "2027-01-02" },
      { from: "JED", to: "LHR", start: "2027-01-05", end: "2027-01-02" },
      { from: "JED", to: "LHR", start: "2027-01-01", end: "2028-06-01" },
      { from: "JED", to: "LHR", start: "2027-01-01", end: "2027-01-02", pax: "12" },
      { from: "JED", to: "LHR", start: "2027-01-01", end: "2027-01-02", cabins: "luxury" },
      { from: "JED", to: "region:mars", start: "2027-01-01", end: "2027-01-02" },
      { from: "JED", to: "LHR", start: "2027-01-01", end: "2027-01-02", trip: "roundtrip" },
      { from: "JED'; DROP TABLE users;--", to: "LHR", start: "2027-01-01", end: "2027-01-02" },
    ];
    for (const b of bad) expect(parseSearchParams(b as unknown as Record<string, string>).ok).toBe(false);
  });
});
