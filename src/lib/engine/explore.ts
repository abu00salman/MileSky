/** MileSky Explore: preset "discovery" searches built on the regular search engine (no separate data). */
import type { AwardOffer, Cabin, SearchQuery } from "@/lib/domain/schema";
import { countryName, getAirport } from "@/lib/geo/airports";
import { PROGRAM_IDS } from "@/lib/domain/programs";
import { addDays, todayIso } from "./query";

import type { ExplorePreset } from "@/lib/domain/constants";
export { EXPLORE_PRESETS, type ExplorePreset } from "@/lib/domain/constants";

export function buildExploreQuery(
  input: { preset: ExplorePreset; from: string[]; balance?: number; program?: string },
  now: Date,
): SearchQuery {
  const start = addDays(todayIso(now), 1);
  const base: SearchQuery = {
    origins: input.preset === "fromSaudi" ? ["JED", "RUH", "DMM"] : input.from,
    destination: { kind: "anywhere" },
    tripType: "oneway",
    startDate: start,
    endDate: addDays(start, 89),
    cabins: ["economy", "business"] as Cabin[],
    passengers: 1,
    directOnly: false,
    maxMiles: null,
    maxTaxesSar: null,
    programs: [],
    sort: "miles",
  };
  switch (input.preset) {
    case "balance":
      return { ...base, maxMiles: input.balance ?? null, programs: input.program && PROGRAM_IDS.includes(input.program) ? [input.program] : [] };
    case "business":
      return { ...base, cabins: ["business", "first"], sort: "value" };
    case "cheapest":
      return { ...base, cabins: ["economy"] };
    case "fromSaudi":
      return { ...base, sort: "value" };
    case "family":
      return { ...base, cabins: ["economy"], passengers: 4 };
    case "weekend":
      return { ...base, endDate: addDays(start, 55) };
    case "direct":
      return { ...base, directOnly: true };
    case "confirmed":
      return base;
  }
}

export interface DestinationSummary {
  code: string;
  city: string;
  cityAr: string | null;
  country: string;
  countryName: { ar: string; en: string };
  lat: number;
  lon: number;
  minMiles: number | null;
  bestOfferId: string;
  cabin: Cabin;
  program: string;
  dates: number;
  isDemo: boolean;
}

export function summarizeDestinations(offers: AwardOffer[], preset: ExplorePreset): DestinationSummary[] {
  let list = offers;
  if (preset === "weekend") list = list.filter((o) => [4, 5].includes(new Date(`${o.date}T00:00:00Z`).getUTCDay()));
  if (preset === "confirmed") list = list.filter((o) => o.seatsRemaining !== null && o.milesCost !== null);
  const by = new Map<string, AwardOffer[]>();
  for (const o of list) by.set(o.destination, [...(by.get(o.destination) ?? []), o]);
  const out: DestinationSummary[] = [];
  for (const [code, group] of by) {
    const a = getAirport(code);
    if (!a) continue;
    const best = [...group].sort((x, y) => (x.milesCost ?? Infinity) - (y.milesCost ?? Infinity))[0]!;
    out.push({
      code,
      city: a.city || a.name,
      cityAr: a.cityAr,
      country: a.country,
      countryName: { ar: countryName(a.country, "ar"), en: countryName(a.country, "en") },
      lat: a.lat,
      lon: a.lon,
      minMiles: best.milesCost,
      bestOfferId: best.id,
      cabin: best.cabin,
      program: best.program,
      dates: new Set(group.map((g) => g.date)).size,
      isDemo: group.every((g) => g.source.isDemo),
    });
  }
  return out.sort((x, y) => (x.minMiles ?? Infinity) - (y.minMiles ?? Infinity)).slice(0, 60);
}
