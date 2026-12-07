import type { AwardOffer, Cabin, FlightSegment } from "@/lib/domain/schema";
import { programBySeatsAeroSource } from "@/lib/domain/programs";
import type { OfferDetails } from "../types";
import type { SeatsAvailability, SeatsTrip } from "./client";

export const PROVIDER_ID = "seats.aero";
export const PROVIDER_LABEL = "Seats.aero";

const CABIN_LETTER: Record<Cabin, "Y" | "W" | "J" | "F"> = {
  economy: "Y",
  premium: "W",
  business: "J",
  first: "F",
};
const CABIN_FROM_STRING: Record<string, Cabin> = {
  economy: "economy",
  premium: "premium",
  premium_economy: "premium",
  business: "business",
  first: "first",
};

/** Parse a number; anything missing, non-numeric, negative — or zero — is Unknown (null). */
export function positiveNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function airlines(v: unknown): string[] | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const list = v
    .split(/[,\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z0-9]{2}$/.test(s));
  return list.length ? [...new Set(list)] : null;
}

/** Seats.aero reports taxes as integers in minor units (e.g. cents) together with TaxesCurrency. */
export function taxes(minor: unknown, currency: unknown): AwardOffer["taxes"] {
  const amount = positiveNumber(minor);
  if (amount === null || typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null;
  return { amount: Math.round(amount) / 100, currency };
}

/** "2026-12-08T09:30:00Z" → "2026-12-08T09:30" (Seats.aero encodes local airport time with a Z suffix). */
export function localTime(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(v);
  return m ? `${m[1]}T${m[2]}` : null;
}

export function offerId(availabilityId: string, cabin: Cabin) {
  return `${PROVIDER_ID}:${availabilityId}:${cabin}`;
}

export function parseOfferId(id: string): { availabilityId: string; cabin: Cabin } | null {
  const m = /^seats\.aero:([A-Za-z0-9_-]{1,64}):(economy|premium|business|first)$/.exec(id);
  return m ? { availabilityId: m[1]!, cabin: m[2] as Cabin } : null;
}

/** One availability record → one offer per available, requested cabin. */
export function mapAvailability(a: SeatsAvailability, wanted: Cabin[], directOnly: boolean): AwardOffer[] {
  const source = (a.Source ?? a.Route.Source ?? "").toString();
  const program = programBySeatsAeroSource(source);
  if (!program) return [];
  const out: AwardOffer[] = [];
  for (const cabin of wanted) {
    const L = CABIN_LETTER[cabin];
    const rec = a as Record<string, unknown>;
    if (rec[`${L}Available`] !== true) continue;
    const isDirect = typeof rec[`${L}Direct`] === "boolean" ? (rec[`${L}Direct`] as boolean) : null;
    if (directOnly && isDirect !== true) continue;
    const pref = directOnly ? "Direct" : "";
    const miles =
      positiveNumber(rec[`${L}${pref}MileageCostRaw`]) ??
      positiveNumber(rec[`${L}${pref}MileageCost`]);
    out.push({
      id: offerId(a.ID, cabin),
      program: program.id,
      airlines: airlines(rec[`${L}${pref}Airlines`]) ?? airlines(rec[`${L}Airlines`]),
      origin: a.Route.OriginAirport.toUpperCase(),
      destination: a.Route.DestinationAirport.toUpperCase(),
      date: a.Date.slice(0, 10),
      cabin,
      milesCost: miles,
      taxes: taxes(rec[`${L}${pref}TotalTaxes`] ?? rec[`${L}TotalTaxesRaw`] ?? rec[`${L}TotalTaxes`], a.TaxesCurrency),
      seatsRemaining: positiveNumber(rec[`${L}${pref}RemainingSeats`]),
      direct: isDirect === true ? true : isDirect === false ? false : null,
      stops: isDirect === true ? 0 : null,
      durationMinutes: null,
      departsAt: null,
      arrivesAt: null,
      flightNumbers: null,
      segments: null,
      bookingUrl: program.officialUrl,
      source: { provider: PROVIDER_ID, label: PROVIDER_LABEL, isDemo: false },
      lastUpdated: a.UpdatedAt ?? a.CreatedAt ?? null,
      detailRef: a.ID,
    });
  }
  return out;
}

function carrierFromFlight(fn: string | null): string | null {
  const m = fn ? /^([A-Z0-9]{2})\s?\d+/.exec(fn.toUpperCase()) : null;
  return m ? m[1]! : null;
}

export function mapTrips(
  offerIdValue: string,
  cabin: Cabin,
  trips: SeatsTrip[],
  links: Array<{ label?: string | null; link: string; primary?: boolean | null }>,
): OfferDetails {
  const itineraries = trips
    .filter((t) => !t.Cabin || CABIN_FROM_STRING[t.Cabin.toLowerCase()] === cabin)
    .map((t) => {
      const segments: FlightSegment[] = [...(t.AvailabilitySegments ?? [])]
        .sort((x, y) => (positiveNumber(x.Order) ?? 0) - (positiveNumber(y.Order) ?? 0))
        .map((s) => ({
          flightNumber: s.FlightNumber ?? null,
          carrier: carrierFromFlight(s.FlightNumber ?? null),
          origin: s.OriginAirport.toUpperCase(),
          destination: s.DestinationAirport.toUpperCase(),
          departsAt: localTime(s.DepartsAt),
          arrivesAt: localTime(s.ArrivesAt),
          aircraft: s.AircraftName ?? s.AircraftCode ?? null,
          fareClass: s.FareClass ?? null,
          distanceMiles: positiveNumber(s.Distance),
          cabin: s.Cabin ? (CABIN_FROM_STRING[s.Cabin.toLowerCase()] ?? null) : null,
        }));
      const stopsRaw = t.Stops;
      const stops = stopsRaw === 0 || stopsRaw === "0" ? 0 : positiveNumber(stopsRaw);
      return {
        flightNumbers: (t.FlightNumbers ?? "")
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        segments,
        durationMinutes: positiveNumber(t.TotalDuration),
        stops: stops ?? (segments.length ? segments.length - 1 : null),
        milesCost: positiveNumber(t.MileageCost),
        taxes: taxes(t.TotalTaxes, t.TaxesCurrency),
        seatsRemaining: positiveNumber(t.RemainingSeats),
        departsAt: localTime(t.DepartsAt),
        arrivesAt: localTime(t.ArrivesAt),
        airlines: airlines(t.Carriers) ?? [],
      };
    });
  return {
    offerId: offerIdValue,
    itineraries,
    bookingLinks: links
      .filter((l) => /^https:\/\//i.test(l.link))
      .map((l) => ({ label: l.label ?? "Book", url: l.link, primary: l.primary === true })),
  };
}
