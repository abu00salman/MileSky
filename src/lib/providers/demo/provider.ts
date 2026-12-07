/**
 * DEVELOPMENT-ONLY demo provider.
 *
 * Produces deterministic synthetic availability so the UI, tests and E2E can run without
 * credentials. It is registered only when APP_ENV is "development" or "test" AND DEMO_DATA=true,
 * every offer is flagged `source.isDemo = true`, and the UI labels it "بيانات تجريبية / Demo data".
 * It must never be enabled in production (see providers/registry.ts).
 */
import type { AwardOffer, Cabin, FlightSegment } from "@/lib/domain/schema";
import { getProgram, PROGRAMS } from "@/lib/domain/programs";
import { airportsInRegion, distanceMiles, getAirport } from "@/lib/geo/airports";
import type { AwardProvider, OfferDetails, ProviderSearchParams } from "../types";

export const DEMO_PROVIDER_ID = "demo";

const HUB: Record<string, string> = { alfursan: "JED", "privilege-club": "DOH", skywards: "DXB", "etihad-guest": "AUH" };
const AIRLINE: Record<string, string> = { alfursan: "SV", "privilege-club": "QR", skywards: "EK", "etihad-guest": "EY" };
const CABIN_FACTOR: Record<Cabin, number> = { economy: 1, premium: 1.6, business: 2.6, first: 4 };
const POPULAR = ["LHR", "CDG", "IST", "FRA", "MUC", "AMS", "ZRH", "GVA", "VIE", "FCO", "MXP", "MAD", "BCN", "ATH", "TBS", "BKK", "KUL", "SIN", "MLE", "CMB", "NRT", "ICN", "DPS", "JFK", "IAD", "YYZ", "CAI", "AMM", "BEY", "CMN", "NBO", "SEZ", "SYD", "BOM", "DEL", "KHI", "MNL", "CGK", "HKG", "BAH", "KWI", "MCT"];

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function rand(seed: string) {
  return fnv1a(seed) / 0xffffffff;
}

function* dates(start: string, end: string) {
  const d = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  while (d <= e) {
    yield d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 1);
  }
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function addMinutes(date: string, minutesFromMidnight: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutesFromMidnight);
  return `${d.toISOString().slice(0, 10)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

interface Built {
  offer: AwardOffer;
  details: OfferDetails;
}

function build(origin: string, dest: string, date: string, program: string, cabin: Cabin): Built | null {
  if (origin === dest) return null;
  const o = getAirport(origin);
  const d = getAirport(dest);
  if (!o || !d) return null;
  const seed = `${origin}-${dest}-${date}-${program}-${cabin}`;
  const pAvail = cabin === "first" ? 0.18 : cabin === "business" ? 0.38 : cabin === "premium" ? 0.25 : 0.55;
  if (rand(seed) > pAvail) return null;
  const hub = HUB[program]!;
  const airline = AIRLINE[program]!;
  const direct = origin === hub || dest === hub || (o.country === "SA" && program === "alfursan" && rand(`${seed}:d`) < 0.6);
  const dist = distanceMiles(o, d);
  const band = dist < 1000 ? 12_500 : dist < 2500 ? 22_500 : dist < 4500 ? 35_000 : dist < 7000 ? 45_000 : 60_000;
  const miles = Math.round((band * CABIN_FACTOR[cabin] * (0.9 + rand(`${seed}:m`) * 0.4)) / 500) * 500;
  const seats = 1 + Math.floor(rand(`${seed}:s`) * 6);
  const taxAmount = Math.round((40 + dist * 0.03 + rand(`${seed}:t`) * 300) * 100) / 100;
  const depMin = 60 * (1 + Math.floor(rand(`${seed}:h`) * 22)) + (rand(`${seed}:mm`) < 0.5 ? 0 : 30);
  const flightMinutes = Math.round(dist / 8 + 30);
  const segs: FlightSegment[] = [];
  const fn = (k: string) => `${airline}${100 + Math.floor(rand(`${seed}:${k}`) * 899)}`;
  let total: number;
  if (direct) {
    segs.push({ flightNumber: fn("a"), carrier: airline, origin, destination: dest, departsAt: addMinutes(date, depMin), arrivesAt: addMinutes(date, depMin + flightMinutes), aircraft: "Boeing 787-9", fareClass: cabin === "business" ? "I" : cabin === "first" ? "A" : "X", distanceMiles: dist, cabin });
    total = flightMinutes;
  } else {
    const h = getAirport(hub)!;
    const l1 = Math.round(distanceMiles(o, h) / 8 + 30);
    const l2 = Math.round(distanceMiles(h, d) / 8 + 30);
    const lay = 90 + Math.floor(rand(`${seed}:l`) * 180);
    segs.push({ flightNumber: fn("a"), carrier: airline, origin, destination: hub, departsAt: addMinutes(date, depMin), arrivesAt: addMinutes(date, depMin + l1), aircraft: "Airbus A320", fareClass: null, distanceMiles: distanceMiles(o, h), cabin });
    segs.push({ flightNumber: fn("b"), carrier: airline, origin: hub, destination: dest, departsAt: addMinutes(date, depMin + l1 + lay), arrivesAt: addMinutes(date, depMin + l1 + lay + l2), aircraft: "Boeing 777-300ER", fareClass: null, distanceMiles: distanceMiles(h, d), cabin });
    total = l1 + lay + l2;
  }
  const id = `${DEMO_PROVIDER_ID}:${origin}-${dest}-${date}-${program}:${cabin}`;
  const prog = getProgram(program)!;
  const offer: AwardOffer = {
    id,
    program,
    airlines: [airline],
    origin,
    destination: dest,
    date,
    cabin,
    milesCost: miles,
    taxes: { amount: taxAmount, currency: "USD" },
    seatsRemaining: seats,
    direct,
    stops: direct ? 0 : 1,
    durationMinutes: total,
    departsAt: segs[0]!.departsAt,
    arrivesAt: segs.at(-1)!.arrivesAt,
    flightNumbers: segs.map((s) => s.flightNumber!),
    segments: segs,
    bookingUrl: prog.officialUrl,
    source: { provider: DEMO_PROVIDER_ID, label: "Demo data", isDemo: true },
    // Demo "observed at" time: the start of the current hour (never a future date).
    lastUpdated: new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString(),
    detailRef: id,
  };
  return {
    offer,
    details: {
      offerId: id,
      itineraries: [
        {
          flightNumbers: offer.flightNumbers!,
          segments: segs,
          durationMinutes: total,
          stops: offer.stops,
          milesCost: miles,
          taxes: offer.taxes,
          seatsRemaining: seats,
          departsAt: offer.departsAt,
          arrivesAt: offer.arrivesAt,
          airlines: [airline],
        },
      ],
      bookingLinks: [{ label: prog.name.en, url: prog.officialUrl, primary: true }],
    },
  };
}

export class DemoProvider implements AwardProvider {
  readonly id = DEMO_PROVIDER_ID;
  readonly label = "Demo data";
  readonly isDemo = true;
  readonly maxWindowDays = 365;

  supportedPrograms() {
    return PROGRAMS.map((p) => p.id);
  }
  health() {
    return { configured: true, authMode: "none" as const };
  }
  estimateCalls() {
    return 0;
  }

  async search(p: ProviderSearchParams): Promise<AwardOffer[]> {
    const dests = p.destinations ?? (p.destinationRegion ? airportsInRegion(p.destinationRegion).filter((a) => a.large).map((a) => a.code).slice(0, 25) : POPULAR);
    const out: AwardOffer[] = [];
    for (const origin of p.origins)
      for (const dest of dests)
        for (const date of dates(p.startDate, p.endDate))
          for (const program of p.programs)
            for (const cabin of p.cabins) {
              const b = build(origin, dest, date, program, cabin);
              if (!b) continue;
              if (p.directOnly && !b.offer.direct) continue;
              out.push(b.offer);
              if (out.length > 5000) return out;
            }
    return out;
  }

  async details(offerId: string): Promise<OfferDetails | null> {
    const m = /^demo:([A-Z]{3})-([A-Z]{3})-(\d{4}-\d{2}-\d{2})-([a-z-]+):(economy|premium|business|first)$/.exec(offerId);
    if (!m) return null;
    return build(m[1]!, m[2]!, m[3]!, m[4]!, m[5] as Cabin)?.details ?? null;
  }

  /** Lookup used by the flight details page to render the summary of a demo offer. */
  offer(offerId: string): AwardOffer | null {
    const m = /^demo:([A-Z]{3})-([A-Z]{3})-(\d{4}-\d{2}-\d{2})-([a-z-]+):(economy|premium|business|first)$/.exec(offerId);
    if (!m) return null;
    return build(m[1]!, m[2]!, m[3]!, m[4]!, m[5] as Cabin)?.offer ?? null;
  }
}
