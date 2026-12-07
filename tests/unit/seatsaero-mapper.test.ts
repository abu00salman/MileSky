import { describe, expect, it } from "vitest";
import { availabilitySchema, searchResponseSchema, tripsResponseSchema } from "@/lib/providers/seatsaero/client";
import { localTime, mapAvailability, mapTrips, parseOfferId, positiveNumber, taxes } from "@/lib/providers/seatsaero/mapper";
import { searchPage1, tripsResponse } from "../fixtures/seatsaero";

const rows = searchResponseSchema.parse(searchPage1).data!;

describe("Seats.aero mapper", () => {
  it("treats missing, zero and invalid numbers as Unknown (null), never 0", () => {
    expect(positiveNumber(undefined)).toBeNull();
    expect(positiveNumber(0)).toBeNull();
    expect(positiveNumber("")).toBeNull();
    expect(positiveNumber("abc")).toBeNull();
    expect(positiveNumber("85,000")).toBe(85000);
    expect(taxes(0, "USD")).toBeNull();
    expect(taxes(12050, "SAR")).toEqual({ amount: 120.5, currency: "SAR" });
    expect(taxes(100, null)).toBeNull();
  });

  it("maps one offer per available requested cabin", () => {
    const offers = mapAvailability(availabilitySchema.parse(rows[0]), ["economy", "business", "first"], false);
    expect(offers.map((o) => o.cabin)).toEqual(["economy", "business"]);
    const [y, j] = offers;
    expect(y).toMatchObject({ id: "seats.aero:avail1:economy", program: "alfursan", origin: "JED", destination: "LHR", date: "2027-01-10", milesCost: 25000, seatsRemaining: 4, direct: true, stops: 0, airlines: ["SV"] });
    expect(y!.taxes).toEqual({ amount: 120.5, currency: "SAR" });
    // Business: seats 0 and taxes 0 in the source mean "not reported".
    expect(j!.seatsRemaining).toBeNull();
    expect(j!.taxes).toBeNull();
    expect(j!.airlines).toEqual(["SV", "AF"]);
    expect(j!.durationMinutes).toBeNull();
    expect(j!.source).toEqual({ provider: "seats.aero", label: "Seats.aero", isDemo: false });
  });

  it("uses direct-only costs when only direct flights are requested", () => {
    const [j] = mapAvailability(availabilitySchema.parse(rows[0]), ["business"], true);
    expect(j).toMatchObject({ milesCost: 75000, seatsRemaining: 2, airlines: ["SV"], taxes: { amount: 180, currency: "SAR" } });
    expect(mapAvailability(availabilitySchema.parse(rows[1]), ["business"], true)).toEqual([]);
  });

  it("parses formatted string costs and ignores unknown programs", () => {
    const [qr] = mapAvailability(availabilitySchema.parse(rows[1]), ["business"], false);
    expect(qr).toMatchObject({ program: "privilege-club", milesCost: 85000, direct: false, stops: null });
    expect(mapAvailability(availabilitySchema.parse(rows[2]), ["business"], false)).toEqual([]);
  });

  it("maps trips to ordered segments and filters unsafe booking links", () => {
    const t = tripsResponseSchema.parse(tripsResponse);
    const d = mapTrips("seats.aero:avail1:business", "business", t.data!, t.booking_links!);
    expect(d.itineraries).toHaveLength(1);
    const it0 = d.itineraries[0]!;
    expect(it0.segments.map((s) => s.flightNumber)).toEqual(["SV1020", "SV 117"]);
    expect(it0.segments[0]).toMatchObject({ carrier: "SV", origin: "JED", destination: "RUH", departsAt: "2027-01-10T09:30" });
    expect(it0).toMatchObject({ durationMinutes: 600, stops: 1, milesCost: 70000, taxes: null, seatsRemaining: 2 });
    expect(d.bookingLinks).toEqual([{ label: "Book on Saudia", url: "https://www.saudia.com/", primary: true }]);
  });

  it("parses offer ids strictly", () => {
    expect(parseOfferId("seats.aero:avail1:business")).toEqual({ availabilityId: "avail1", cabin: "business" });
    expect(parseOfferId("seats.aero:../x:business")).toBeNull();
    expect(parseOfferId("demo:x:business")).toBeNull();
    expect(localTime("2027-01-10T09:30:00Z")).toBe("2027-01-10T09:30");
    expect(localTime(null)).toBeNull();
  });
});
