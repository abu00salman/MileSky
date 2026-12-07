/**
 * Server-side HTTP client for the Seats.aero Partner API.
 *
 * Auth: either a Pro/partner API key sent as `Partner-Authorization: <key>`, or an OAuth access
 * token (apps approved by Seats.aero) sent as `Authorization: Bearer <token>`.
 * Credentials never leave the server; errors never echo them.
 *
 * Endpoint shapes follow the public Partner API (cached search, bulk availability, trips, routes).
 * See docs/DATA_SOURCES.md for the fields we rely on and how to re-verify them.
 */
import { z } from "zod";
import { HttpError } from "@/lib/infra/resilience";

export type SeatsAeroAuth = { kind: "api_key"; key: string } | { kind: "oauth"; accessToken: string };

const num = z.union([z.number(), z.string()]).nullish();
const bool = z.boolean().nullish();
const str = z.string().nullish();

export const routeSchema = z
  .object({
    ID: str,
    OriginAirport: z.string(),
    OriginRegion: str,
    DestinationAirport: z.string(),
    DestinationRegion: str,
    NumDaysOut: num,
    Distance: num,
    Source: str,
  })
  .passthrough();

const cabinFields = (L: "Y" | "W" | "J" | "F") => ({
  [`${L}Available`]: bool,
  [`${L}MileageCost`]: num,
  [`${L}MileageCostRaw`]: num,
  [`${L}DirectMileageCost`]: num,
  [`${L}DirectMileageCostRaw`]: num,
  [`${L}RemainingSeats`]: num,
  [`${L}DirectRemainingSeats`]: num,
  [`${L}Airlines`]: str,
  [`${L}DirectAirlines`]: str,
  [`${L}Direct`]: bool,
  [`${L}TotalTaxes`]: num,
  [`${L}TotalTaxesRaw`]: num,
  [`${L}DirectTotalTaxes`]: num,
});

export const availabilitySchema = z
  .object({
    ID: z.string(),
    RouteID: str,
    Route: routeSchema,
    Date: z.string(),
    Source: str,
    CreatedAt: str,
    UpdatedAt: str,
    TaxesCurrency: str,
    TaxesCurrencySymbol: str,
    ...cabinFields("Y"),
    ...cabinFields("W"),
    ...cabinFields("J"),
    ...cabinFields("F"),
  })
  .passthrough();
export type SeatsAvailability = z.infer<typeof availabilitySchema> & Record<string, unknown>;

export const searchResponseSchema = z
  .object({
    data: z.array(availabilitySchema).nullish(),
    count: num,
    hasMore: bool,
    moreURL: str,
    cursor: num,
  })
  .passthrough();

export const segmentSchema = z
  .object({
    ID: str,
    FlightNumber: str,
    Distance: num,
    FareClass: str,
    AircraftName: str,
    AircraftCode: str,
    OriginAirport: z.string(),
    DestinationAirport: z.string(),
    DepartsAt: str,
    ArrivesAt: str,
    Cabin: str,
    Order: num,
  })
  .passthrough();

export const tripSchema = z
  .object({
    ID: str,
    AvailabilityID: str,
    AvailabilitySegments: z.array(segmentSchema).nullish(),
    TotalDuration: num,
    Stops: num,
    Carriers: str,
    RemainingSeats: num,
    MileageCost: num,
    TotalTaxes: num,
    TaxesCurrency: str,
    FlightNumbers: str,
    DepartsAt: str,
    ArrivesAt: str,
    Cabin: str,
    Source: str,
    UpdatedAt: str,
  })
  .passthrough();
export type SeatsTrip = z.infer<typeof tripSchema>;

export const tripsResponseSchema = z
  .object({
    data: z.array(tripSchema).nullish(),
    booking_links: z
      .array(z.object({ label: str, link: z.string(), primary: bool }).passthrough())
      .nullish(),
  })
  .passthrough();

export interface CachedSearchParams {
  origins: string[];
  destinations: string[];
  startDate: string;
  endDate: string;
  cabins?: string[];
  sources?: string[];
  directOnly?: boolean;
  take?: number;
  skip?: number;
  cursor?: number | string;
}

export interface BulkAvailabilityParams {
  source: string;
  cabin?: string;
  startDate: string;
  endDate: string;
  originRegion?: string;
  destinationRegion?: string;
  take?: number;
  skip?: number;
  cursor?: number | string;
}

export class SeatsAeroClient {
  constructor(
    private baseUrl: string,
    private auth: SeatsAeroAuth,
    private fetchImpl: typeof fetch,
    private timeoutMs = 15_000,
  ) {}

  private headers(): HeadersInit {
    const h: Record<string, string> = { Accept: "application/json", "User-Agent": "MileSky/1.0" };
    if (this.auth.kind === "api_key") h["Partner-Authorization"] = this.auth.key;
    else h.Authorization = `Bearer ${this.auth.accessToken}`;
    return h;
  }

  private async get<T>(path: string, params: Record<string, string | number | boolean | undefined>, schema: z.ZodType<T>): Promise<T> {
    const url = new URL(this.baseUrl.replace(/\/$/, "") + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    const res = await this.fetchImpl(url.toString(), { headers: this.headers(), signal: AbortSignal.timeout(this.timeoutMs) });
    if (!res.ok) {
      const retryAfter = Number(res.headers.get("Retry-After")) || undefined;
      // Body may describe the error; keep it short and never include request headers.
      let detail = "";
      try {
        detail = (await res.text()).slice(0, 200);
      } catch {
        /* ignore */
      }
      throw new HttpError(res.status, `seats.aero ${path} -> ${res.status} ${detail}`.trim(), retryAfter);
    }
    const json = await res.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new Error(`seats.aero ${path}: unexpected response shape: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data;
  }

  /** Cached Search: specific origin(s) → destination(s) over a date range. */
  cachedSearch(p: CachedSearchParams) {
    return this.get(
      "/search",
      {
        origin_airport: p.origins.join(","),
        destination_airport: p.destinations.join(","),
        start_date: p.startDate,
        end_date: p.endDate,
        cabins: p.cabins?.join(","),
        sources: p.sources?.join(","),
        only_direct_flights: p.directOnly ? true : undefined,
        take: p.take ?? 500,
        skip: p.skip,
        cursor: p.cursor,
        order_by: "lowest_mileage",
      },
      searchResponseSchema,
    );
  }

  /** Bulk Availability: one program, optional region filters. Used for region / "anywhere" searches. */
  bulkAvailability(p: BulkAvailabilityParams) {
    return this.get(
      "/availability",
      {
        source: p.source,
        cabin: p.cabin,
        start_date: p.startDate,
        end_date: p.endDate,
        origin_region: p.originRegion,
        destination_region: p.destinationRegion,
        take: p.take ?? 1000,
        skip: p.skip,
        cursor: p.cursor,
      },
      searchResponseSchema,
    );
  }

  /** Trip-level itineraries (segments, times, booking links) for one availability record. */
  trips(availabilityId: string) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(availabilityId)) throw new HttpError(400, "invalid availability id");
    return this.get(`/trips/${availabilityId}`, {}, tripsResponseSchema);
  }
}
