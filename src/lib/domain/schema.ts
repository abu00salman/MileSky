/**
 * MileSky Unified Flight Schema.
 *
 * Every provider maps its raw data into these shapes. RULE: a value the source did not give is
 * `null` (Unknown) — never 0, never a guess. The UI renders `null` as "Unknown / غير معروف".
 */
import type { CalendarDay } from "@/lib/engine/calendar";
import { z } from "zod";

import { CABINS, type Cabin, type Region, type SortKey } from "./constants";
export { CABINS, REGIONS, SORTS, WINDOW_DAYS, type Cabin, type Region, type SortKey } from "./constants";
export const cabinSchema = z.enum(CABINS);

export const iataSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "invalid IATA airport code");

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "invalid date");

export interface Money {
  /** Amount in major units (e.g. 55.98). */
  amount: number;
  /** ISO 4217 currency code. */
  currency: string;
}

export interface FlightSegment {
  flightNumber: string | null;
  /** Marketing/operating carrier IATA code, derived from the flight number when not explicit. */
  carrier: string | null;
  origin: string;
  destination: string;
  /** Local wall-clock time "YYYY-MM-DDTHH:mm" at the airport (no timezone conversion). */
  departsAt: string | null;
  arrivesAt: string | null;
  aircraft: string | null;
  fareClass: string | null;
  distanceMiles: number | null;
  cabin: Cabin | null;
}

export interface DataSourceInfo {
  /** Provider id, e.g. "seats.aero". */
  provider: string;
  /** Human label shown in the UI. */
  label: string;
  /** true only for the development demo provider. Demo data is never shown as real availability. */
  isDemo: boolean;
}

/**
 * One award availability offer: a route + date + cabin + loyalty program.
 * Detailed itinerary fields (segments, times, duration) may be null until trip details are loaded.
 */
export interface AwardOffer {
  /** Stable id: "<provider>:<sourceRecordId>:<cabin>". Used for the flight details page. */
  id: string;
  program: string;
  /** Operating/marketing airlines (IATA codes) as reported by the source. */
  airlines: string[] | null;
  origin: string;
  destination: string;
  /** Departure date (local) YYYY-MM-DD. */
  date: string;
  cabin: Cabin;
  /** Miles/points per passenger. */
  milesCost: number | null;
  /** Taxes & carrier fees per passenger. */
  taxes: Money | null;
  seatsRemaining: number | null;
  direct: boolean | null;
  stops: number | null;
  durationMinutes: number | null;
  departsAt: string | null;
  arrivesAt: string | null;
  flightNumbers: string[] | null;
  segments: FlightSegment[] | null;
  /** Official airline / program booking URL. */
  bookingUrl: string | null;
  source: DataSourceInfo;
  /** When the source last observed this availability (ISO-8601). */
  lastUpdated: string | null;
  /** Opaque reference the provider can use to fetch itinerary details. */
  detailRef: string | null;
}

export type DestinationQuery =
  | { kind: "airports"; codes: string[] }
  | { kind: "country"; country: string }
  | { kind: "region"; region: Region }
  | { kind: "anywhere" };


export interface SearchQuery {
  origins: string[];
  destination: DestinationQuery;
  tripType: "oneway" | "roundtrip";
  /** Outbound date window (inclusive). */
  startDate: string;
  endDate: string;
  /** Return window for round trips (inclusive). */
  returnStartDate?: string;
  returnEndDate?: string;
  cabins: Cabin[];
  passengers: number;
  directOnly: boolean;
  maxMiles: number | null;
  /** Max taxes per passenger in SAR (converted when the currency rate is known). */
  maxTaxesSar: number | null;
  /** Program ids to include; empty = all enabled programs. */
  programs: string[];
  sort: SortKey;
}

export type ProviderState =
  | "ok"
  | "not_configured"
  | "disabled"
  | "quota_exhausted"
  | "circuit_open"
  | "error"
  | "unsupported_query";

export interface ProviderOutcome {
  provider: string;
  label: string;
  state: ProviderState;
  /** Machine-readable detail; never contains secrets. */
  message?: string;
  resultCount: number;
  cached: boolean;
  isDemo: boolean;
}

export interface SearchResponse {
  query: SearchQuery;
  outbound: AwardOffer[];
  inbound: AwardOffer[];
  providers: ProviderOutcome[];
  /** true when at least one provider returned real (non-demo) data successfully. */
  hasLiveData: boolean;
  generatedAt: string;
  /** Set by /api/v1/search: counts before trimming the lists sent to the browser. */
  totals?: { outbound: number; inbound: number };
  truncated?: boolean;
  /** Set by /api/v1/search: outbound seat calendar computed over the full (untrimmed) result set. */
  calendar?: CalendarDay[];
}
