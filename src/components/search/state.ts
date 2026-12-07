/** Client-side search form state <-> URL query string (mirrors src/lib/engine/query.ts). */
import type { Cabin, Region, SortKey } from "@/lib/domain/schema";

export type DestKind = "airports" | "country" | "region" | "anywhere";

export interface SearchState {
  from: string[];
  destKind: DestKind;
  to: string[];
  country: string;
  region: Region | "";
  trip: "oneway" | "roundtrip";
  start: string;
  end: string;
  rstart: string;
  rend: string;
  cabins: Cabin[];
  pax: number;
  direct: boolean;
  maxMiles: string;
  maxTaxes: string;
  programs: string[];
  sort: SortKey;
}

export function isoToday(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10);
}

export function plusDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function defaultState(home?: string | null): SearchState {
  const today = isoToday();
  return {
    from: home ? [home] : [],
    destKind: "airports",
    to: [],
    country: "",
    region: "",
    trip: "oneway",
    start: today,
    end: plusDays(today, 30),
    rstart: plusDays(today, 7),
    rend: plusDays(today, 37),
    cabins: ["economy", "business"],
    pax: 1,
    direct: false,
    maxMiles: "",
    maxTaxes: "",
    programs: [],
    sort: "miles",
  };
}

const codes = (s: string | null) =>
  (s ?? "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{3}$/.test(c));

export function stateFromParams(sp: URLSearchParams, home?: string | null): SearchState {
  const s = defaultState(home);
  if (sp.get("from")) s.from = codes(sp.get("from"));
  const to = sp.get("to") ?? "";
  if (to === "anywhere") s.destKind = "anywhere";
  else if (to.startsWith("country:")) {
    s.destKind = "country";
    s.country = to.slice(8).toUpperCase();
  } else if (to.startsWith("region:")) {
    s.destKind = "region";
    s.region = to.slice(7) as Region;
  } else if (to) s.to = codes(to);
  if (sp.get("trip") === "roundtrip") s.trip = "roundtrip";
  for (const k of ["start", "end", "rstart", "rend"] as const) {
    const v = sp.get(k);
    if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) s[k] = v;
  }
  const cabins = (sp.get("cabins") ?? "").split(",").filter((c) => ["economy", "premium", "business", "first"].includes(c)) as Cabin[];
  if (cabins.length) s.cabins = cabins;
  const pax = Number(sp.get("pax"));
  if (pax >= 1 && pax <= 9) s.pax = pax;
  s.direct = sp.get("direct") === "1";
  s.maxMiles = sp.get("maxMiles") ?? "";
  s.maxTaxes = sp.get("maxTaxes") ?? "";
  s.programs = (sp.get("programs") ?? "").split(",").filter(Boolean);
  const sort = sp.get("sort");
  if (sort === "miles" || sort === "duration" || sort === "value" || sort === "date") s.sort = sort;
  return s;
}

export function destParam(s: SearchState): string {
  switch (s.destKind) {
    case "anywhere":
      return "anywhere";
    case "country":
      return s.country ? `country:${s.country}` : "";
    case "region":
      return s.region ? `region:${s.region}` : "";
    default:
      return s.to.join(",");
  }
}

export function stateToParams(s: SearchState): URLSearchParams {
  const p = new URLSearchParams();
  p.set("from", s.from.join(","));
  p.set("to", destParam(s));
  if (s.trip === "roundtrip") {
    p.set("trip", "roundtrip");
    p.set("rstart", s.rstart);
    p.set("rend", s.rend);
  }
  p.set("start", s.start);
  p.set("end", s.end);
  p.set("cabins", s.cabins.join(","));
  if (s.pax !== 1) p.set("pax", String(s.pax));
  if (s.direct) p.set("direct", "1");
  if (s.maxMiles) p.set("maxMiles", s.maxMiles);
  if (s.maxTaxes) p.set("maxTaxes", s.maxTaxes);
  if (s.programs.length) p.set("programs", s.programs.join(","));
  if (s.sort !== "miles") p.set("sort", s.sort);
  return p;
}

export function validate(s: SearchState): (keyof SearchState)[] {
  const bad: (keyof SearchState)[] = [];
  if (!s.from.length) bad.push("from");
  if (!destParam(s)) bad.push(s.destKind === "airports" ? "to" : s.destKind === "country" ? "country" : "region");
  if (!s.start || !s.end || s.end < s.start) bad.push("end");
  if (s.trip === "roundtrip" && (!s.rstart || !s.rend || s.rend < s.rstart || s.rstart < s.start)) bad.push("rend");
  if (!s.cabins.length) bad.push("cabins");
  return bad;
}
