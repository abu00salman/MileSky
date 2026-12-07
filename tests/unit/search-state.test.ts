import { describe, expect, it } from "vitest";
import { defaultState, plusDays, stateFromParams, stateToParams, validate } from "@/components/search/state";
import { parseSearchParams } from "@/lib/engine/query";

describe("search form state <-> URL", () => {
  it("round-trips through the URL", () => {
    const s = { ...defaultState("RUH"), to: ["LHR", "LGW"], start: "2027-01-01", end: "2027-01-31", cabins: ["business" as const], pax: 2, direct: true, maxMiles: "90000", programs: ["alfursan"], sort: "value" as const };
    const back = stateFromParams(stateToParams(s));
    expect(back).toMatchObject({ from: ["RUH"], to: ["LHR", "LGW"], start: "2027-01-01", end: "2027-01-31", cabins: ["business"], pax: 2, direct: true, maxMiles: "90000", programs: ["alfursan"], sort: "value" });
  });

  it("produces URLs the server-side parser accepts (form and API stay in sync)", () => {
    const today = defaultState().start;
    for (const dest of [{ destKind: "airports" as const, to: ["LHR"] }, { destKind: "country" as const, country: "GB" }, { destKind: "region" as const, region: "Europe" as const }, { destKind: "anywhere" as const }]) {
      const s = { ...defaultState("JED"), ...dest, start: plusDays(today, 1), end: plusDays(today, 30) };
      const parsed = parseSearchParams(stateToParams(s));
      expect(parsed.ok, JSON.stringify(dest)).toBe(true);
    }
  });

  it("ignores junk in the URL", () => {
    const s = stateFromParams(new URLSearchParams("from=jed,<script>,XXXX&cabins=gold,first&pax=42&start=yesterday"));
    expect(s.from).toEqual(["JED"]);
    expect(s.cabins).toEqual(["first"]);
    expect(s.pax).toBe(1);
    expect(s.start).toBe(defaultState().start);
  });

  it("validates required fields and date order", () => {
    const s = { ...defaultState(), end: "2000-01-01", cabins: [] };
    expect(validate(s)).toEqual(expect.arrayContaining(["from", "to", "end", "cabins"]));
    expect(validate({ ...defaultState("JED"), destKind: "anywhere" })).toEqual([]);
  });
});
