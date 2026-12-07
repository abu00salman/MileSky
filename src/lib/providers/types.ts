import type { AwardOffer, Cabin, FlightSegment, Money, Region } from "@/lib/domain/schema";
import type { KVStore } from "@/lib/infra/kv";

export interface ProviderSearchParams {
  origins: string[];
  /** Explicit destination airports, or null when searching a region / anywhere. */
  destinations: string[] | null;
  /** Used with destinations === null. null = anywhere. */
  destinationRegion: Region | null;
  startDate: string;
  endDate: string;
  cabins: Cabin[];
  /** MileSky program ids. */
  programs: string[];
  directOnly: boolean;
}

export interface OfferDetails {
  offerId: string;
  itineraries: Array<{
    flightNumbers: string[];
    segments: FlightSegment[];
    durationMinutes: number | null;
    stops: number | null;
    milesCost: number | null;
    taxes: Money | null;
    seatsRemaining: number | null;
    departsAt: string | null;
    arrivesAt: string | null;
    airlines: string[];
  }>;
  bookingLinks: Array<{ label: string; url: string; primary: boolean }>;
}

export interface ProviderHealth {
  configured: boolean;
  /** Short reason when not configured, e.g. "missing SEATS_AERO_API_KEY". */
  reason?: string;
  authMode?: "api_key" | "oauth" | "none";
}

export interface ProviderDeps {
  kv: KVStore;
  fetch: typeof fetch;
  now: () => Date;
}

/**
 * A source of award availability. Implementations MUST:
 *  - map raw data to the Unified Flight Schema with `null` for unknown values;
 *  - never fabricate availability (only the demo provider produces synthetic data, flagged isDemo);
 *  - keep credentials server-side and never include them in errors or results.
 */
export interface AwardProvider {
  readonly id: string;
  readonly label: string;
  readonly isDemo: boolean;
  /** Maximum outbound window (days) this source can answer. */
  readonly maxWindowDays: number;
  /** MileSky program ids this provider can return. */
  supportedPrograms(): string[];
  health(): ProviderHealth;
  /** Cost in upstream API calls this query is expected to consume (for quota checks). */
  estimateCalls(params: ProviderSearchParams): number;
  search(params: ProviderSearchParams, deps: ProviderDeps): Promise<AwardOffer[]>;
  /** Itinerary details for an offer id produced by this provider. */
  details(offerId: string, deps: ProviderDeps): Promise<OfferDetails | null>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}
