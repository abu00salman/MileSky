/**
 * Search query parsing/validation and URL (share link) serialization.
 * URL format: /search?from=JED,RUH&to=LHR|country:GB|region:Europe|anywhere&start=YYYY-MM-DD&end=...
 *             &trip=oneway|roundtrip&rstart=&rend=&cabins=business&pax=2&direct=1&maxMiles=&maxTaxes=
 *             &programs=alfursan,skywards&sort=miles|duration|value|date
 */
import { z } from "zod";
import { CABINS, REGIONS, SORTS, iataSchema, isoDateSchema, type SearchQuery } from "@/lib/domain/schema";
import { PROGRAM_IDS } from "@/lib/domain/programs";
import { getAirport } from "@/lib/geo/airports";
import { daysBetween } from "./search";

const codesList = (max: number) =>
  z
    .string()
    .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(iataSchema).min(1).max(max));

const destinationParam = z.string().trim().transform((s, ctx) => {
  if (s === "anywhere") return { kind: "anywhere" as const };
  if (s.startsWith("country:")) {
    const c = s.slice(8).toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) {
      ctx.addIssue({ code: "custom", message: "invalid country" });
      return z.NEVER;
    }
    return { kind: "country" as const, country: c };
  }
  if (s.startsWith("region:")) {
    const r = s.slice(7);
    const region = REGIONS.find((x) => x.toLowerCase() === r.toLowerCase());
    if (!region) {
      ctx.addIssue({ code: "custom", message: "invalid region" });
      return z.NEVER;
    }
    return { kind: "region" as const, region };
  }
  const parsed = codesList(20).safeParse(s);
  if (!parsed.success) {
    ctx.addIssue({ code: "custom", message: "invalid destination" });
    return z.NEVER;
  }
  return { kind: "airports" as const, codes: parsed.data };
});

const optionalInt = (min: number, max: number) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : Number(v)))
    .pipe(z.number().int().min(min).max(max).nullable());

export const searchParamsSchema = z
  .object({
    from: codesList(10),
    to: destinationParam,
    trip: z.enum(["oneway", "roundtrip"]).default("oneway"),
    start: isoDateSchema,
    end: isoDateSchema,
    rstart: isoDateSchema.optional(),
    rend: isoDateSchema.optional(),
    cabins: z
      .string()
      .default("economy,business")
      .transform((s) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))])
      .pipe(z.array(z.enum(CABINS)).min(1)),
    pax: z.coerce.number().int().min(1).max(9).default(1),
    direct: z
      .union([z.literal("1"), z.literal("0"), z.literal("true"), z.literal("false"), z.boolean()])
      .optional()
      .transform((v) => v === "1" || v === "true" || v === true),
    maxMiles: optionalInt(1000, 2_000_000),
    maxTaxes: optionalInt(0, 100_000),
    programs: z
      .string()
      .optional()
      .transform((s) => (s ? [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))] : []))
      .pipe(z.array(z.enum(PROGRAM_IDS as [string, ...string[]]))),
    sort: z.enum(SORTS).default("miles"),
  })
  .superRefine((v, ctx) => {
    if (v.end < v.start) ctx.addIssue({ code: "custom", path: ["end"], message: "end before start" });
    if (daysBetween(v.start, v.end) > 365) ctx.addIssue({ code: "custom", path: ["end"], message: "window longer than 365 days" });
    for (const c of v.from) if (!getAirport(c)) ctx.addIssue({ code: "custom", path: ["from"], message: `unknown airport ${c}` });
    if (v.to.kind === "airports")
      for (const c of v.to.codes) if (!getAirport(c)) ctx.addIssue({ code: "custom", path: ["to"], message: `unknown airport ${c}` });
    if (v.trip === "roundtrip") {
      if (!v.rstart || !v.rend) ctx.addIssue({ code: "custom", path: ["rstart"], message: "return dates required" });
      else if (v.rend < v.rstart || v.rstart < v.start)
        ctx.addIssue({ code: "custom", path: ["rstart"], message: "invalid return window" });
      else if (daysBetween(v.rstart, v.rend) > 365) ctx.addIssue({ code: "custom", path: ["rend"], message: "return window too long" });
    }
  });

export type SearchParamsInput = z.input<typeof searchParamsSchema>;

export function toSearchQuery(v: z.output<typeof searchParamsSchema>): SearchQuery {
  return {
    origins: v.from,
    destination: v.to,
    tripType: v.trip,
    startDate: v.start,
    endDate: v.end,
    returnStartDate: v.trip === "roundtrip" ? v.rstart : undefined,
    returnEndDate: v.trip === "roundtrip" ? v.rend : undefined,
    cabins: v.cabins,
    passengers: v.pax,
    directOnly: v.direct,
    maxMiles: v.maxMiles,
    maxTaxesSar: v.maxTaxes,
    programs: v.programs,
    sort: v.sort,
  };
}

export function parseSearchParams(input: URLSearchParams | Record<string, string | undefined>) {
  const obj: Record<string, string> = {};
  if (input instanceof URLSearchParams) input.forEach((v, k) => (obj[k] = v));
  else for (const [k, v] of Object.entries(input)) if (typeof v === "string") obj[k] = v;
  const parsed = searchParamsSchema.safeParse(obj);
  if (!parsed.success) return { ok: false as const, issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
  return { ok: true as const, query: toSearchQuery(parsed.data) };
}

export function destinationToParam(d: SearchQuery["destination"]): string {
  switch (d.kind) {
    case "airports":
      return d.codes.join(",");
    case "country":
      return `country:${d.country}`;
    case "region":
      return `region:${d.region}`;
    case "anywhere":
      return "anywhere";
  }
}

export function queryToSearchParams(q: SearchQuery): URLSearchParams {
  const p = new URLSearchParams();
  p.set("from", q.origins.join(","));
  p.set("to", destinationToParam(q.destination));
  p.set("trip", q.tripType);
  p.set("start", q.startDate);
  p.set("end", q.endDate);
  if (q.tripType === "roundtrip" && q.returnStartDate && q.returnEndDate) {
    p.set("rstart", q.returnStartDate);
    p.set("rend", q.returnEndDate);
  }
  p.set("cabins", q.cabins.join(","));
  p.set("pax", String(q.passengers));
  if (q.directOnly) p.set("direct", "1");
  if (q.maxMiles !== null) p.set("maxMiles", String(q.maxMiles));
  if (q.maxTaxesSar !== null) p.set("maxTaxes", String(q.maxTaxesSar));
  if (q.programs.length) p.set("programs", q.programs.join(","));
  p.set("sort", q.sort);
  return p;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
