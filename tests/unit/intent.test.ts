import { describe, expect, it } from "vitest";
import { parseIntent } from "@/lib/ai/intent";

const now = new Date("2026-12-07T10:00:00Z");

describe("parseIntent (rule-based assistant fallback)", () => {
  it("parses an Arabic request with city names, cabin and 'next month'", () => {
    const r = parseIntent("ابي رحلة من الرياض الى لندن درجة رجال الأعمال الشهر الجاي", { now });
    expect(r.missing).toEqual([]);
    expect(r.query?.origins).toEqual(["RUH"]);
    expect(r.query?.destination).toEqual({ kind: "airports", codes: expect.arrayContaining(["LHR", "LGW"]) });
    expect(r.query?.cabins).toEqual(["business"]);
    expect(r.query?.startDate).toBe("2027-01-01");
    expect(r.query?.endDate).toBe("2027-01-31");
  });

  it("handles a clitic preposition (للندن) and a region destination", () => {
    expect(parseIntent("من جدة للندن", { now }).query?.destination).toMatchObject({ kind: "airports" });
    const r = parseIntent("مقعدين درجة أعمال من جدة إلى أوروبا", { now });
    expect(r.query?.origins).toEqual(["JED"]);
    expect(r.query?.destination).toEqual({ kind: "region", region: "Europe" });
    expect(r.query?.passengers).toBe(2);
  });

  it("parses English IATA codes, direct-only and a miles budget split per passenger", () => {
    const r = parseIntent("Direct flights from DXB to JFK in first for 2 people, I have 300k miles", { now });
    expect(r.query?.origins).toEqual(["DXB"]);
    expect(r.query?.destination).toEqual({ kind: "airports", codes: ["JFK"] });
    expect(r.query?.directOnly).toBe(true);
    expect(r.query?.cabins).toContain("first");
    expect(r.query?.passengers).toBe(2);
    expect(r.query?.maxMiles).toBe(150_000);
  });

  it("falls back to the home airport and asks for what is missing", () => {
    expect(parseIntent("I want to fly to Tokyo", { now, homeAirport: "RUH" }).query?.origins).toEqual(["RUH"]);
    const r = parseIntent("I want to fly somewhere nice", { now });
    expect(r.query).toBeNull();
    expect(r.missing).toContain("origin");
    expect(r.topic).toBe("search");
  });

  it("never starts a window in the past and caps day windows at 365", () => {
    const r = parseIntent("JED to CAI in 900 days", { now });
    expect(r.query?.startDate).toBe("2026-12-07");
    expect(r.query?.endDate).toBe("2027-12-07");
  });

  it("detects non-search topics", () => {
    expect(parseIntent("Is it better to pay cash or miles?", { now }).topic).toBe("cash_vs_miles");
    expect(parseIntent("كم رصيدي في المحفظة؟", { now }).topic).toBe("wallet");
  });

  it("picks programs by name", () => {
    expect(parseIntent("RUH to LHR with Qatar avios or Etihad", { now }).query?.programs).toEqual(["privilege-club", "etihad-guest"]);
  });
});
