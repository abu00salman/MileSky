/**
 * MileSky Calculator — pure functions. Every result carries the assumptions it used so the UI can show
 * them next to the number (source and date of any rate included).
 */
import { round2 } from "./currency";

export interface Assumption {
  key: string;
  value: string;
  source: string;
}

/** Value you get per mile when redeeming instead of paying cash (SAR per mile). */
export function redemptionValue(input: { cashPriceSar: number; taxesSar: number; miles: number }) {
  if (input.miles <= 0) return null;
  const saved = input.cashPriceSar - input.taxesSar;
  return { sarPerMile: round2((saved / input.miles) * 100) / 100, halalasPerMile: round2((saved / input.miles) * 100), savedSar: round2(saved) };
}

/** Cash vs miles for a party of N, valuing miles at the user's own SAR/mile assumption. */
export function cashVsMiles(input: { cashPricePerPaxSar: number; milesPerPax: number; taxesPerPaxSar: number; passengers: number; sarPerMile: number }) {
  const n = Math.max(1, Math.floor(input.passengers));
  const cashTotal = round2(input.cashPricePerPaxSar * n);
  const milesTotal = input.milesPerPax * n;
  const taxesTotal = round2(input.taxesPerPaxSar * n);
  const milesCostSar = round2(milesTotal * input.sarPerMile);
  const awardTotalSar = round2(milesCostSar + taxesTotal);
  return {
    cashTotal,
    milesTotal,
    taxesTotal,
    milesCostSar,
    awardTotalSar,
    savingSar: round2(cashTotal - awardTotalSar),
    recommendation: awardTotalSar < cashTotal ? ("miles" as const) : awardTotalSar > cashTotal ? ("cash" as const) : ("equal" as const),
    effectiveSarPerMile: milesTotal > 0 ? round2(((cashTotal - taxesTotal) / milesTotal) * 10000) / 10000 : null,
  };
}

/** Buying the missing miles vs paying cash. */
export function buyMilesVsCash(input: { milesNeeded: number; balance: number; pricePer1000Sar: number; taxesSar: number; cashPriceSar: number }) {
  const missing = Math.max(0, input.milesNeeded - input.balance);
  // Programs sell in blocks; round up to the next 1,000.
  const toBuy = Math.ceil(missing / 1000) * 1000;
  const buyCost = round2((toBuy / 1000) * input.pricePer1000Sar);
  const total = round2(buyCost + input.taxesSar);
  return { missing, toBuy, buyCost, totalWithTaxes: total, cheaperThanCash: total < input.cashPriceSar, differenceSar: round2(input.cashPriceSar - total) };
}

/** Yearly return of a rewards card, in miles and SAR (using the user's valuation assumption). */
export function cardReturn(input: { monthlySpendSar: number; pointsPerSar: number; transferFrom: number; transferTo: number; sarPerMile: number; annualFeeSar: number }) {
  const points = input.monthlySpendSar * 12 * input.pointsPerSar;
  const miles = input.transferFrom > 0 ? Math.floor((points / input.transferFrom) * input.transferTo) : 0;
  const valueSar = round2(miles * input.sarPerMile);
  const net = round2(valueSar - input.annualFeeSar);
  const spend = input.monthlySpendSar * 12;
  return { points: Math.floor(points), miles, valueSar, netSar: net, returnPct: spend > 0 ? round2((net / spend) * 100) : 0 };
}

/** Taxes and fees for a party (per-pax amount known, optional extra fees e.g. booking fee). */
export function familyTaxes(input: { taxesPerPaxSar: number; adults: number; children: number; childTaxFactor: number; extraFeesSar: number }) {
  const total = input.taxesPerPaxSar * input.adults + input.taxesPerPaxSar * input.childTaxFactor * input.children + input.extraFeesSar;
  return { total: round2(total), perPerson: round2(total / Math.max(1, input.adults + input.children)) };
}
