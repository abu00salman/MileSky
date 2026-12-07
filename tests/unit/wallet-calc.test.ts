import { describe, expect, it } from "vitest";
import { buyMilesVsCash, cardReturn, cashVsMiles, familyTaxes, redemptionValue } from "@/lib/calculator/calc";
import { expiryReminders, milesGap, transferSuggestions } from "@/lib/wallet/wallet";
import { classifyMatches, fingerprint } from "@/lib/radar/radar";
import type { AwardOffer } from "@/lib/domain/schema";

describe("calculator", () => {
  it("computes redemption value", () => {
    expect(redemptionValue({ cashPriceSar: 8000, taxesSar: 500, miles: 75000 })).toEqual({ sarPerMile: 0.1, halalasPerMile: 10, savedSar: 7500 });
    expect(redemptionValue({ cashPriceSar: 1, taxesSar: 0, miles: 0 })).toBeNull();
  });
  it("compares cash vs miles for a family", () => {
    const r = cashVsMiles({ cashPricePerPaxSar: 6000, milesPerPax: 70000, taxesPerPaxSar: 400, passengers: 4, sarPerMile: 0.04 });
    expect(r).toMatchObject({ cashTotal: 24000, milesTotal: 280000, taxesTotal: 1600, milesCostSar: 11200, awardTotalSar: 12800, savingSar: 11200, recommendation: "miles" });
    expect(r.effectiveSarPerMile).toBe(0.08);
  });
  it("buy-miles comparison rounds purchases up to 1,000 blocks", () => {
    expect(buyMilesVsCash({ milesNeeded: 70000, balance: 61200, pricePer1000Sar: 100, taxesSar: 300, cashPriceSar: 2000 })).toMatchObject({ missing: 8800, toBuy: 9000, buyCost: 900, totalWithTaxes: 1200, cheaperThanCash: true });
  });
  it("card return and family taxes", () => {
    expect(cardReturn({ monthlySpendSar: 10000, pointsPerSar: 1, transferFrom: 2, transferTo: 1, sarPerMile: 0.04, annualFeeSar: 1000 })).toMatchObject({ points: 120000, miles: 60000, valueSar: 2400, netSar: 1400 });
    expect(familyTaxes({ taxesPerPaxSar: 400, adults: 2, children: 2, childTaxFactor: 0.75, extraFeesSar: 100 })).toEqual({ total: 1500, perPerson: 375 });
  });
});

describe("wallet", () => {
  it("computes the gap", () => {
    expect(milesGap(100000, 45000, 2)).toEqual({ needed: 90000, missing: 0, enough: true });
    expect(milesGap(50000, 45000, 2)).toEqual({ needed: 90000, missing: 40000, enough: false });
  });
  it("produces expiry reminders", () => {
    const r = expiryReminders(
      [
        { programId: "a", balance: 10, expiresOn: "2026-12-20" },
        { programId: "b", balance: 10, expiresOn: "2027-02-20" },
        { programId: "c", balance: 0, expiresOn: "2026-12-10" },
        { programId: "d", balance: 10, expiresOn: "2030-01-01" },
        { programId: "e", balance: 10, expiresOn: "2026-12-01" },
      ],
      new Date("2026-12-07T12:00:00Z"),
    );
    expect(r.map((x) => [x.programId, x.level])).toEqual([["e", "expired"], ["a", "urgent"], ["b", "soon"]]);
  });
  it("suggests transfers only from rules provided (verified upstream)", () => {
    const s = transferSuggestions(10000, "alfursan", [{ bankProgram: "bank-x", airlineProgram: "alfursan", ratioFrom: 3, ratioTo: 1, minTransfer: 5000, sourceUrl: "https://bank.example/terms", verifiedAt: "2026-12-01" }], { "bank-x": 40000 });
    expect(s[0]).toMatchObject({ pointsNeeded: 30000, have: 40000, sufficient: true });
    expect(transferSuggestions(0, "alfursan", [], {})).toEqual([]);
  });
});

describe("radar matching", () => {
  const o = (miles: number, date = "2027-01-10") => ({ program: "alfursan", origin: "JED", destination: "LHR", date, cabin: "business", milesCost: miles }) as AwardOffer;
  it("deduplicates by fingerprint and flags price drops", () => {
    const sent = new Set([fingerprint(o(70000))]);
    const r = classifyMatches([o(70000), o(60000), o(80000, "2027-01-11")], sent, 70000);
    expect(r.map((x) => [x.offer.milesCost, x.reason])).toEqual([[60000, "price_drop"], [80000, "new"]]);
  });
});
